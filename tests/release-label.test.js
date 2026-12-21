import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import config from '../vite.config.js';

test('main menu displays the real package version, including patch releases',async()=>{
 const pkg=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8'));
 const source=await readFile(new URL('../index.html',import.meta.url),'utf8');
 const plugin=config.plugins.find(p=>p.name==='north-drive-release');
 const result=await plugin.transformIndexHtml(source);
 assert.equal(result.match(/<span data-build-version>([^<]+)<\/span>/)?.[1],pkg.version);
 assert.ok(!result.includes('__ND_RELEASE__'));
});
