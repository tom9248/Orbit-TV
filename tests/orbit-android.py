"""Exercise the installed, signed release APK through Android's real input stack."""
import os, re, subprocess, time, xml.etree.ElementTree as ET
from pathlib import Path
PKG=os.environ["ORBIT_PACKAGE"]
TV=PKG=="tv.orbit.online"
OUT=Path("device-results");OUT.mkdir(exist_ok=True)
def adb(*args,check=True):
    return subprocess.run(["adb",*args],check=check,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=60).stdout.decode(errors="replace")
def key(name):
    adb("shell","input","keyevent",name)
def nodes():
    adb("shell","uiautomator","dump","/sdcard/orbit-test.xml")
    return list(ET.fromstring(adb("shell","cat","/sdcard/orbit-test.xml")).iter("node"))
def label(n):
    return n.get("content-desc") or n.get("text") or ""
def find(pattern,timeout=50):
    end=time.monotonic()+timeout
    while time.monotonic()<end:
        try:
            for n in nodes():
                if re.search(pattern,label(n),re.I):return n
        except (ET.ParseError,subprocess.CalledProcessError):pass
        time.sleep(1)
    raise AssertionError("Missing visible control: "+pattern)
def tap(pattern):
    n=find(pattern)
    x,y,X,Y=map(int,re.findall(r"\d+",n.get("bounds")))
    adb("shell","input","tap",str((x+X)//2),str((y+Y)//2))
def seconds():
    n=find(r"\d\d:\d\d\s*/\s*\d\d:\d\d")
    a,b=map(int,re.search(r"(\d\d):(\d\d)\s*/",label(n)).groups())
    return a*60+b
def screenshot(filename):
    with open(OUT/filename,"wb") as f: subprocess.run(["adb","exec-out","screencap","-p"],stdout=f,check=False)
try:
    adb("install","-r","orbit.apk")
    adb("logcat","-c")
    adb("shell","am","start","-W","-n",PKG+"/.MainActivity")
    find(r"^Settings$")
    print("PASS: signed APK installed, launched and settings available",flush=True)
    if not TV:
        tap(r"^VOD$"); find(r"^VOD$"); tap(r"^My library$"); find(r"^My library$")
    tap(r"^Settings$")
    find(r"Google Drive playback")
    tap(r"Player test")
    find(r"Orbit test clip")
    # Playback is verified by the changing time counter, not just a visible player.
    first=seconds();time.sleep(3);assert seconds()>first,"Video did not advance"
    if TV:
        key("KEYCODE_DPAD_DOWN");key("KEYCODE_DPAD_CENTER")
    else:
        tap(r"^Pause$")
    find(r"^Play$");paused=seconds();time.sleep(2);assert abs(seconds()-paused)<=1,"Pause did not hold"
    if TV:
        key("KEYCODE_DPAD_RIGHT");assert seconds()>=paused+7,"Remote seek did not move"
        key("KEYCODE_DPAD_CENTER")
    else:
        tap(r"Forward 10 seconds");assert seconds()>=paused+7,"Touch seek did not move"
        tap(r"^Play$")
    resumed=seconds();time.sleep(2);assert seconds()>resumed,"Resume did not advance"
    screenshot("player.png")
    if TV:key("KEYCODE_BACK")
    else:tap(r"Back to guide")
    find(r"^Settings$")
    assert any(PKG in line for line in adb("shell","dumpsys","activity","activities").splitlines() if "ResumedActivity" in line or "topResumedActivity" in line),"App no longer foreground"
    assert not re.search(r"FATAL EXCEPTION[^\n]*\n[^\n]*Process: "+re.escape(PKG),adb("logcat","-d","-s","AndroidRuntime")),"App crash"
    print("PASS: custom video decode, pause, seek, resume, return to guide; no app crash",flush=True)
finally:
    screenshot("last-screen.png")
    (OUT/"logcat.txt").write_text(adb("logcat","-d","-s","AndroidRuntime",check=False))
