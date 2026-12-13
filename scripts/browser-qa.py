import asyncio, json, os
from playwright.async_api import async_playwright
B='http://localhost:4173/blindspothackathon/'
R=[]
def ok(name, cond, note=''):
    R.append((name, bool(cond), note)); print(('PASS' if cond else 'FAIL'), name, note)
async def idb_keys(pg):
    return await pg.evaluate("""() => new Promise(res => { const r = indexedDB.open('leadduty-files',1); r.onupgradeneeded=()=>r.result.createObjectStore('files'); r.onsuccess=()=>{ const tx=r.result.transaction('files','readonly'); const q=tx.objectStore('files').getAllKeys(); q.onsuccess=()=>res(q.result.map(String)); }; })""")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width':1280,'height':900}, accept_downloads=True)
        pg = await ctx.new_page()
        errs=[]; reqs=[]
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
        pg.on('request', lambda r: reqs.append(r.url))
        await pg.goto(B)
        await pg.screenshot(path='/tmp/qa/01-landing.png', full_page=True)
        await pg.click('button:has-text("Explore the demo")'); await pg.wait_for_timeout(400)
        ok('demo loads', 'case/overview' in pg.url)
        # refresh nested tab
        await pg.goto(B+'#/case/deadlines'); await pg.reload(); await pg.wait_for_timeout(300)
        ok('refresh nested tab', await pg.locator('h3:has-text("Environmental investigation")').count()>0)
        # documents
        await pg.goto(B+'#/case/documents'); await pg.wait_for_timeout(200)
        for f,kind in [('/tmp/qa/lab.pdf','lab_report'),('/tmp/qa/photo.png','photo')]:
            await pg.select_option('#doc-kind', kind)
            await pg.set_input_files('#doc-file', f)
            await pg.click('button:has-text("Upload document")'); await pg.wait_for_timeout(400)
        n_up = await pg.locator('text=File on this device').count()
        ok('pdf+image upload', n_up>=2, f'{n_up} files')
        await pg.set_input_files('#doc-file', '/tmp/qa/bad.exe'); await pg.click('button:has-text("Upload document")'); await pg.wait_for_timeout(200)
        ok('invalid type rejected', await pg.locator('text=Only PDFs and photos').count()>0)
        await pg.set_input_files('#doc-file', '/tmp/qa/big.pdf'); await pg.click('button:has-text("Upload document")'); await pg.wait_for_timeout(200)
        ok('over 15MB rejected', await pg.locator('text=larger than 15 MB').count()>0)
        await pg.set_input_files('#doc-file', [])
        # link doc to event
        sel = pg.locator('select[id^="link-"]').last
        opts = await sel.locator('option').all_text_contents()
        await sel.select_option(index=1); await pg.locator('button:has-text("Link")').last.click(); await pg.wait_for_timeout(200)
        await pg.reload(); await pg.wait_for_timeout(400)
        keys = await idb_keys(pg)
        ok('files persist after refresh (IndexedDB)', len(keys)>=2, f'{len(keys)} keys')
        ok('link persists', await pg.locator('ul[aria-label="Linked events"] li').count()>=1)
        await pg.screenshot(path='/tmp/qa/02-documents.png', full_page=True)
        # checker with PDF
        await pg.goto(B+'#/case/checker'); await pg.wait_for_timeout(300)
        await pg.select_option('#rc-source', 'new')
        await pg.set_input_files('input[aria-label="Load the reply from a PDF or text file"]', '/tmp/qa/reply.pdf'); await pg.wait_for_timeout(1500)
        t = await pg.input_value('#rc-text')
        ok('PDF text extracted locally', 'November 20, 2026' in t, t[:60].replace('\n',' '))
        await pg.click('button:has-text("Check this reply")'); await pg.wait_for_timeout(300)
        body = await pg.inner_text('main')
        ok('brush-off flagged', 'does not say which steps' in body)
        ok('confidence shown', 'Confidence:' in body)
        ok('timeline conflict found', 'Your timeline records' in body)
        await pg.screenshot(path='/tmp/qa/03-checker.png', full_page=True)
        await pg.click('button:has-text("Save results")'); await pg.wait_for_timeout(300)
        # reminder
        await pg.goto(B+'#/case/followups'); await pg.wait_for_timeout(200); await pg.fill('#rem-label','Call agency'); await pg.click('button:has-text("Add reminder")'); await pg.wait_for_timeout(200)
        # print to pdf
        await pg.goto(B+'#/case/evidence'); await pg.wait_for_timeout(300)
        await pg.emulate_media(media='print'); await pg.pdf(path='/tmp/qa/record.pdf', format='Letter', print_background=False); await pg.emulate_media(media='screen')
        await pg.goto(B+'#/case/packet'); await pg.wait_for_timeout(300)
        await pg.emulate_media(media='print'); await pg.pdf(path='/tmp/qa/packet.pdf', format='Letter'); await pg.emulate_media(media='screen')
        ok('print PDFs produced', os.path.getsize('/tmp/qa/record.pdf')>5000 and os.path.getsize('/tmp/qa/packet.pdf')>5000)
        # backup
        await pg.goto(B+'#/case/evidence'); await pg.wait_for_timeout(300)
        async with pg.expect_download() as dl:
            await pg.click('button:has-text("Download complete backup")')
        d = await dl.value; await d.save_as('/tmp/qa/backup.json')
        bk = json.load(open('/tmp/qa/backup.json'))
        ok('backup has files + family data', len(bk['files'])>=2 and 'family.v1' in bk['moduleData'], f"{len(bk['files'])} files")
        # second case for isolation
        await pg.goto(B); await pg.click('button:has-text("Start a case")'); await pg.wait_for_timeout(300)
        await pg.goto(B+'#/case/documents'); 
        ok('new case has no documents (no leak)', await pg.locator('text=No documents yet').count()==1)
        # delete all
        await pg.goto(B+'#/case/facts'); await pg.click('button:has-text("Delete all data")'); await pg.click('.confirm-box button:has-text("Delete")'); await pg.wait_for_timeout(500)
        ls = await pg.evaluate("Object.keys(localStorage).filter(k=>k.startsWith('leadduty.'))")
        keys = await idb_keys(pg)
        ok('delete all clears storage + files', ls==[] and keys==[], f'{ls} {keys}')
        # restore
        await pg.goto(B); await pg.set_input_files('input[aria-label="Restore a backup file"]', '/tmp/qa/backup.json'); await pg.wait_for_timeout(800)
        keys = await idb_keys(pg)
        fam = await pg.evaluate("Object.keys(localStorage).filter(k=>k.startsWith('leadduty.family'))")
        ok('restore brings back case, files, letters', len(keys)>=2 and len(fam)==1, f'{len(keys)} files')
        # restore again -> conflict
        await pg.goto(B); await pg.set_input_files('input[aria-label="Restore a backup file"]', '/tmp/qa/backup.json'); await pg.wait_for_timeout(500)
        ok('duplicate id asks before overwriting', await pg.locator('text=already on this device').count()==1)
        await pg.click('button:has-text("Keep both")'); await pg.wait_for_timeout(600)
        n = await pg.evaluate("JSON.parse(localStorage.getItem('leadduty.cases.v1')).length")
        ok('keep both -> 2 cases', n==2)
        # delete one case removes its files only
        before = len(await idb_keys(pg))
        await pg.goto(B+'#/case/facts'); await pg.click('button:has-text("Delete this case")'); await pg.click('.confirm-box button:has-text("Delete")'); await pg.wait_for_timeout(500)
        after = len(await idb_keys(pg))
        ok('delete one case removes only its files', after == before//2, f'{before}->{after}')
        # keyboard
        await pg.goto(B); await pg.wait_for_timeout(200)
        seq=[]
        for i in range(6):
            await pg.keyboard.press('Tab')
            seq.append(await pg.evaluate("document.activeElement.textContent.trim().slice(0,30)"))
        ok('keyboard tab order', 'Skip to content' in seq[0] and any('Start a case' in s for s in seq), str(seq))
        await pg.screenshot(path='/tmp/qa/04-focus.png')
        # axe
        axe = open('node_modules/axe-core/axe.min.js').read()
        await pg.goto(B); await pg.click('button:has-text("Explore the demo")'); await pg.wait_for_timeout(400)
        viol={}
        for t in ['overview','facts','timeline','deadlines','documents','letters','checker','followups','packet','evidence']:
            await pg.goto(B+f'#/case/{t}'); await pg.wait_for_timeout(250)
            await pg.add_script_tag(content=axe)
            v = await pg.evaluate("axe.run(document,{runOnly:['wcag2a','wcag2aa']}).then(r=>r.violations.map(v=>v.id+':'+v.nodes.length))")
            viol[t]=v
        await pg.goto(B+'#/case/checker'); await pg.wait_for_timeout(300); await pg.click('button:has-text("Check this reply")'); await pg.wait_for_timeout(300)
        await pg.screenshot(path='/tmp/qa/07-checker-2col.png', full_page=True)
        await pg.add_script_tag(content=axe)
        viol['checker-results'] = await pg.evaluate("axe.run(document,{runOnly:['wcag2a','wcag2aa']}).then(r=>r.violations.map(v=>v.id+':'+v.nodes.length))")
        await pg.goto(B+'#/case/overview'); await pg.wait_for_timeout(300); await pg.screenshot(path='/tmp/qa/08-overview.png', full_page=True)
        await pg.goto(B+'#/case/deadlines'); await pg.wait_for_timeout(300); await pg.screenshot(path='/tmp/qa/09-steps.png')
        await pg.goto(B+'#/case/letters'); await pg.wait_for_timeout(300); await pg.click('button:has-text("Write a draft")'); await pg.wait_for_timeout(300); await pg.screenshot(path='/tmp/qa/10-letters.png', full_page=True)
        print('AXE', json.dumps(viol))
        # mobile
        await pg.set_viewport_size({'width':390,'height':844}); await pg.goto(B+'#/case/overview'); await pg.wait_for_timeout(300)
        await pg.screenshot(path='/tmp/qa/05-mobile.png')
        await pg.click('button[aria-label="Open menu"]'); await pg.wait_for_timeout(300)
        await pg.screenshot(path='/tmp/qa/05b-mobile-menu.png')
        await pg.click('.sidebar a.side-link:has-text("Timeline")'); await pg.wait_for_timeout(300)
        ok('mobile menu navigates', 'case/timeline' in pg.url)
        await pg.set_viewport_size({'width':820,'height':1100}); await pg.goto(B+'#/case/timeline'); await pg.wait_for_timeout(300)
        await pg.screenshot(path='/tmp/qa/06-tablet.png')
        ext=[u for u in reqs if not u.startswith('http://localhost:4173') and not u.startswith('blob:') and not u.startswith('data:')]
        ok('no external network requests', ext==[], str(ext[:3]))
        ok('no console errors', errs==[], str(errs[:3]))
        json.dump(R, open('/tmp/qa/results.json','w'))
        await b.close()
asyncio.run(main())
