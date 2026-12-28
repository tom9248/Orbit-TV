"""Run the native Orbit Play iOS app on an iPhone simulator using Appium."""
import json, os, time, urllib.request
BASE="http://127.0.0.1:4723"
def req(path,method="GET",body=None):
    r=urllib.request.Request(BASE+path,data=json.dumps(body).encode() if body is not None else None,headers={"Content-Type":"application/json"},method=method)
    with urllib.request.urlopen(r,timeout=240) as f:return json.load(f)["value"]
caps={"platformName":"iOS","appium:app":os.path.abspath("ios-output/OrbitPlay-Simulator.app"),"appium:automationName":"XCUITest","appium:udid":os.environ["SIM_UDID"],"appium:deviceName":os.environ["SIM_NAME"],"appium:platformVersion":os.environ["SIM_VERSION"],"appium:bundleId":"tv.orbit.play","appium:webviewConnectTimeout":90000}
sid=req("/session","POST",{"capabilities":{"alwaysMatch":caps}})["sessionId"]
p="/session/"+sid
def js(script):return req(p+"/execute/sync","POST",{"script":script,"args":[]})
def wait(script,timeout=45):
    end=time.monotonic()+timeout
    while time.monotonic()<end:
        if js(script):return
        time.sleep(1)
    raise AssertionError("Browser assertion timed out")
def tap(selector):
    wait("return !!document.querySelector("+json.dumps(selector)+")")
    el=req(p+"/element","POST",{"using":"css selector","value":selector})["element-6066-11e4-a52e-4f735466cecf"]
    req(p+"/element/"+el+"/click","POST",{})
try:
    # Start in native context, then access the app's own WKWebView, not Safari.
    end=time.monotonic()+90
    while time.monotonic()<end:
        contexts=req(p+"/contexts")
        web=next((c for c in contexts if isinstance(c,str) and c.startswith("WEBVIEW")),None)
        if web:
            req(p+"/context","POST",{"name":web})
            break
        time.sleep(2)
    else: raise AssertionError("Native Orbit Play webview not detected")
    wait("return document.title==='Orbit Play' && !!document.querySelector('#rail [data-do=vod]')")
    tap('#rail [data-do="vod"]');wait("return document.body.dataset.playView==='vod'")
    tap('#rail [data-do="playSaved"]');wait("return document.body.dataset.playView==='playSaved'")
    tap('#rail [data-do="settings"]');wait("return !!document.querySelector('[data-do=driveSetup]')")
    tap('[data-do="diagnosticPlayback"]')
    wait("return document.querySelector('#localVideo')?.currentTime>1")
    tap('[data-do="pause"]');wait("return document.querySelector('#localVideo')?.paused")
    pos=js("return document.querySelector('#localVideo').currentTime")
    tap('[data-do="forward"]');wait("return document.querySelector('#localVideo').currentTime>="+str(pos+8))
    tap('[data-do="pause"]');wait("return !document.querySelector('#localVideo').paused")
    tap('#player [data-do="back"]');wait("return document.querySelector('#player').hidden")
    print("PASS: installed native iOS app navigation, video playback, pause, seek, resume and return")
finally:
    req(p,"DELETE")
