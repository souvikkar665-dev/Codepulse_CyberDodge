"""Start BriefReady: python start.py [--port 8000] [--local]"""

import argparse
import socket
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "backend"))


def lan_address() -> str:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
            probe.connect(("10.255.255.255", 1))  # no data is sent
            return probe.getsockname()[0]
    except OSError:
        return ""


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--local", action="store_true", help="only this computer may connect")
    args = parser.parse_args()

    import uvicorn

    print(f"\n  On this computer:   http://localhost:{args.port}")
    if not args.local and lan_address():
        print(f"  Phone, same Wi-Fi:  http://{lan_address()}:{args.port}")
    print("  Stop with Ctrl+C\n")
    uvicorn.run("app.main:app", host="127.0.0.1" if args.local else "0.0.0.0", port=args.port)


if __name__ == "__main__":
    main()
