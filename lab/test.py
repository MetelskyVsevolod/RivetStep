"""Offline WebGL regression checks. Run after npm run build."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from shutil import which
import json

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=which("chromium"),args=["--enable-unsafe-swiftshader"])
    page = b.new_page(viewport={"width":900,"height":600})
    errors=[]
    page.on("pageerror",lambda e: (errors.append(str(e)),print(str(e))))
    page.context.set_offline(True)
    page.set_content(Path("dist/Harbor.html").read_text())
    def settle():
        page.wait_for_function("window.harbor && harbor.inspect().stats.pending===0 && harbor.inspect().stats.fps>0")
        state = page.evaluate("harbor.inspect()")
        print(json.dumps(state["stats"]))
        return state["stats"]
    near = settle()
    assert near["high"] and near["culled"] and near["calls"] <= 14 and all(near["instances"])
    page.screenshot(path="dist/near.png")
    camera = page.evaluate("harbor.inspect().camera")
    page.click("#lod")
    page.wait_for_function("harbor.inspect().stats.optimized===false")
    full = settle()
    assert page.evaluate("harbor.inspect().camera") == camera
    assert full["visible"] == near["visible"]
    assert full["instances"] == [0,0,sum(near["instances"])]
    assert full["triangles"] == 1316*full["visible"]*16+6
    assert full["triangles"] > near["triangles"]
    assert "—" not in page.inner_text("tbody")
    page.screenshot(path="dist/compare.png")
    page.click("#lod")
    page.wait_for_function("harbor.inspect().stats.optimized===true")
    assert settle()["triangles"] == near["triangles"]
    page.evaluate("harbor.apply({...harbor.inspect(),camera:[60,125,95]})")
    page.wait_for_function("harbor.inspect().stats.high===0")
    far = settle()
    assert "—" in page.inner_text("#full")
    assert near["residentBytes"] > 0 and far["residentBytes"] == 0
    assert far["visible"] > near["visible"]
    assert far["triangles"]/far["visible"] < near["triangles"]/near["visible"]
    page.evaluate("harbor.apply({...harbor.inspect(),camera:[17,13,23],budget:1})")
    page.wait_for_function("harbor.inspect().stats.high===1")
    assert settle()["loaded"] > near["loaded"]
    page.click('summary')
    page.fill('textarea','{}')
    page.click('#apply')
    assert page.inner_text('#notice') and page.evaluate("harbor.inspect().budget") == 1
    page.click('#reset')
    page.wait_for_function("harbor.inspect().stats.high>1")
    assert settle()['triangles']==near['triangles']
    from PIL import Image
    frame = Image.open("dist/near.png").convert("RGB")
    assert frame.crop((300,180,600,420)).getcolors(50) is None
    import struct, base64
    data = base64.b64encode(struct.pack("<9f",0,0,0,1,0,0,0,1,0)).decode()
    triangle = {"asset":{"version":"2.0"},"scenes":[{"nodes":[0]}],"nodes":[{"mesh":0}],
        "meshes":[{"primitives":[{"attributes":{"POSITION":0}}]}],
        "accessors":[{"bufferView":0,"componentType":5126,"count":3,"type":"VEC3","min":[0,0,0],"max":[1,1,0]}],
        "bufferViews":[{"buffer":0,"byteLength":36}],"buffers":[{"byteLength":36,"uri":"data:application/octet-stream;base64,"+data}]}
    page.set_input_files("#model",{"name":"test.gltf","mimeType":"model/gltf+json","buffer":json.dumps(triangle).encode()})
    page.wait_for_function("harbor.inspect().stats.triangles === "+str(near["triangles"]+1))
    assert not errors, errors
    b.close()
