#!/usr/bin/env python3
"""Render an animated BrassMoon SVG at exact frame times with Chromium and FFmpeg."""

import argparse
import base64
from contextlib import contextmanager, suppress
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import time


class Browser:
    def __init__(self, commands, replies):
        self.commands = commands
        self.replies = replies
        self.buffer = b""
        self.request_id = 0
        self.session = None

    def call(self, method, **params):
        self.request_id += 1
        request = {"id": self.request_id, "method": method, "params": params}
        if self.session:
            request["sessionId"] = self.session
        self.commands.write(json.dumps(request).encode() + b"\0")
        self.commands.flush()
        while True:
            while b"\0" not in self.buffer:
                chunk = self.replies.read1(65536)
                if not chunk:
                    raise RuntimeError("Chromium closed its DevTools pipe")
                self.buffer += chunk
            message, self.buffer = self.buffer.split(b"\0", 1)
            response = json.loads(message)
            if response.get("id") == self.request_id:
                if "error" in response:
                    raise RuntimeError(response["error"])
                return response["result"]

    def evaluate(self, expression):
        response = self.call("Runtime.evaluate", expression=expression, awaitPromise=True, returnByValue=True)
        if "exceptionDetails" in response:
            raise RuntimeError(response["exceptionDetails"])
        return response["result"].get("value")

    def load(self, source, width, height):
        target = self.call("Target.createTarget", url="about:blank")["targetId"]
        self.session = self.call("Target.attachToTarget", targetId=target, flatten=True)["sessionId"]
        self.call("Emulation.setDeviceMetricsOverride", width=width, height=height,
                  deviceScaleFactor=1, mobile=False)
        self.call("Emulation.setEmulatedMedia", features=[{"name": "prefers-reduced-motion", "value": "no-preference"}])
        self.call("Page.navigate", url=source.as_uri())
        for _ in range(200):
            if self.evaluate('document.readyState === "complete" && document.documentElement.localName === "svg"'):
                break
            time.sleep(.05)
        else:
            raise RuntimeError(f"Could not load SVG: {source}")
        return self.evaluate("""(async () => {
          const svg = document.documentElement;
          svg.style.width = '100vw';
          svg.style.height = '100vh';
          if (window.BrassMoonFrame) {
            window.BrassMoonFrame(0);
          } else {
            window.exportAnimations = document.getAnimations();
            for (const a of exportAnimations) a.pause();
            await Promise.all(exportAnimations.map(a => a.ready));
          }
          await document.fonts.ready;
          return [Number(svg.dataset.duration), Number(svg.dataset.loopStart), Number(svg.dataset.loopEnd)];
        })()""")

    def frame(self, seconds):
        ms = seconds * 1000
        self.evaluate(f"""(() => {{
          if (window.BrassMoonFrame) return window.BrassMoonFrame({ms});
          document.documentElement.pauseAnimations();
          document.documentElement.setCurrentTime({seconds});
          for (const a of window.exportAnimations) a.currentTime = {ms};
        }})()""")
        return base64.b64decode(self.call("Page.captureScreenshot", format="png", optimizeForSpeed=True)["data"])


@contextmanager
def launch(chrome):
    read_commands, write_commands = os.pipe()
    read_replies, write_replies = os.pipe()
    with tempfile.TemporaryDirectory(prefix="brassmoon-chromium-") as profile:
        # DevTools uses descriptors 3 and 4. No remote-debugging port or existing user profile.
        command = ["bash", "-c", 'exec 3<&"$1" 4>&"$2"; shift 2; exec "$@"',
                   "_", str(read_commands), str(write_replies), chrome,
                   "--headless", "--disable-gpu", "--disable-dev-shm-usage", "--disable-background-networking",
                   "--no-first-run", "--remote-debugging-pipe", f"--user-data-dir={profile}"]
        try:
            process = subprocess.Popen(command, pass_fds=(read_commands, write_replies))
        finally:
            os.close(read_commands)
            os.close(write_replies)
        with os.fdopen(write_commands, "wb") as commands, os.fdopen(read_replies, "rb") as replies:
            try:
                yield Browser(commands, replies)
            finally:
                # Let Chromium stop its profile writers before removing the temporary directory.
                with suppress(BrokenPipeError):
                    commands.write(b'{"id":0,"method":"Browser.close"}\0')
                    commands.flush()
                try:
                    process.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait()


def encode(browser, output, fps, duration, loop_start, loop_end):
    frames = round(duration * fps)
    if frames < 1 or not math.isclose(duration * fps, frames, abs_tol=1e-6):
        raise ValueError("Choose a duration containing a whole number of frames at the selected FPS.")
    command = ["ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error", "-y",
               "-f", "image2pipe", "-framerate", str(fps), "-c:v", "png", "-i", "-", "-an"]
    if output.suffix.lower() == ".mp4":
        command += ["-vf", "scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p",
                    "-c:v", "libx264", "-preset", "fast", "-crf", "16", "-g", str(frames), "-bf", "0",
                    "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709",
                    "-color_trc", "bt709", "-movflags", "+faststart"]
    else:
        command += ["-c:v", "libvpx", "-deadline", "good", "-cpu-used", "5", "-crf", "16",
                    "-qmin", "16", "-qmax", "16", "-b:v", "0", "-g", str(60 * fps),
                    "-keyint_min", str(60 * fps), "-auto-alt-ref", "0", "-pix_fmt", "yuv420p"]
        keyframes = [str(t) for t in (loop_start, loop_end) if t and 0 < t < duration]
        if keyframes:
            command += ["-force_key_frames", ",".join(keyframes)]
    command += ["-threads", "3", str(output)]
    with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
        with encoder.stdin as stream:
            for i in range(frames):
                stream.write(browser.frame(i / fps))
        if encoder.wait() != 0:
            raise RuntimeError("FFmpeg could not encode the video")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path, help="PNG still, H.264 MP4, or VP8 WebM")
    parser.add_argument("--chrome", help="Chromium or Chrome executable")
    parser.add_argument("--size", default="2160x1440", metavar="WIDTHxHEIGHT")
    parser.add_argument("--fps", type=int, default=30)
    parser.add_argument("--seconds", type=float, help="video length (defaults to the source duration)")
    parser.add_argument("--time", type=float, default=0, help="timestamp in seconds for a PNG still")
    args = parser.parse_args()
    try:
        width, height = (int(x) for x in args.size.lower().split("x"))
    except ValueError:
        parser.error("--size expects WIDTHxHEIGHT")
    suffix = args.output.suffix.lower()
    if suffix not in {".webm", ".mp4", ".png"} or not args.source.is_file():
        parser.error("Specify an existing source SVG and a .png, .mp4 or .webm output.")
    if min(width, height, args.fps) <= 0 or (suffix != ".png" and (width % 2 or height % 2)):
        parser.error("Use positive dimensions and FPS, with even dimensions for video.")
    if not math.isfinite(args.time) or args.time < 0:
        parser.error("--time must be finite and nonnegative")
    chrome = args.chrome or shutil.which("chromium") or shutil.which("google-chrome-stable") or shutil.which("google-chrome")
    if not chrome:
        parser.error("Install Chromium or pass --chrome /path/to/chrome")
    with launch(chrome) as browser:
        duration, loop_start, loop_end = browser.load(args.source.resolve(), width, height)
        with tempfile.TemporaryDirectory(dir=args.output.parent) as tmp:
            result = Path(tmp) / args.output.name
            if suffix == ".png":
                result.write_bytes(browser.frame(args.time))
            else:
                if args.seconds is not None:
                    duration = args.seconds
                if not duration or not math.isfinite(duration) or duration <= 0:
                    parser.error("Supply a positive --seconds or a data-duration on the SVG (seconds).")
                encode(browser, result, args.fps, duration, loop_start, loop_end)
            result.replace(args.output)


if __name__ == "__main__":
    main()
