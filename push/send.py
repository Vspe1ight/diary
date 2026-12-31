import json, os, sys, datetime
from zoneinfo import ZoneInfo

cfg = json.loads(os.environ.get("DIARY_PUSH") or "null")
if not cfg:
    print("due=false" if sys.argv[1] == "due" else "DIARY_PUSH 未设置")
    sys.exit(0)

if sys.argv[1] == "due":
    now = datetime.datetime.now(ZoneInfo(cfg.get("tz", "Asia/Shanghai")))
    h, m = map(int, cfg["time"].split(":"))
    late = (now - now.replace(hour=h, minute=m, second=0, microsecond=0)).total_seconds()
    # 定时任务常有延迟，三小时内都补发一次
    due = 0 <= late < 3 * 3600 or os.environ.get("MANUAL") == "true"
    print(f"due={'true' if due else 'false'}")
    print(f"key={now:%Y%m%d}-{h:02d}{m:02d}")
else:
    from pywebpush import webpush
    webpush(cfg["sub"], json.dumps({"title": "日记本", "body": "今天想记下什么？来写几句吧。"}),
            vapid_private_key=cfg["key"], vapid_claims={"sub": cfg["url"]}, ttl=3600)
    print("已推送")