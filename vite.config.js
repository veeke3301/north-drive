import {defineConfig} from 'vite';
import {createHash} from 'node:crypto';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {resolve,relative,sep} from 'node:path';

function northDriveRelease() {
  const pkg=new URL('./package.json',import.meta.url);
  return {
    name:'north-drive-release',
    async transformIndexHtml(html) {
      const {version}=JSON.parse(await readFile(pkg,'utf8'));
      return html.replace('__ND_RELEASE__',version);
    }
  };
}

function northDrivePwa() {
  let out;
  return {
    name: 'north-drive-pwa',
    apply: 'build',
    configResolved(config) {
      out=resolve(config.root,config.build.outDir);
    },
    async closeBundle() {
      const files=(await readdir(out,{recursive:true,withFileTypes:true}))
        .filter(entry=>entry.isFile())
        .map(entry=>relative(out,resolve(entry.parentPath,entry.name)).split(sep).join('/'))
        .filter(name=>name==='index.html'||name==='manifest.webmanifest'||/^(assets|pwa)\//.test(name))
        .sort();
      if (!files.includes('index.html') || !files.includes('manifest.webmanifest')) throw new Error('PWA shell is incomplete');
      const template=await readFile(new URL('./pwa/sw.template.js',import.meta.url),'utf8');
      const hash=createHash('sha256').update(template);
      for(const path of files) hash.update(path).update('\0').update(await readFile(resolve(out,path)));
      // Optional author-made vehicle parts and their loader are cached on demand.
      const optional=files.filter(path=>/^assets\/(?:(?:jzx100-own-guest|w212-shared-cabin-peter)-[^/]+\.glb|GLTFLoader-[^/]+\.js)$/.test(path));
      const source=template.replace('__NORTH_DRIVE_VERSION__',JSON.stringify(hash.digest('hex').slice(0,20)))
        .replace('__NORTH_DRIVE_PRECACHE__',JSON.stringify(files.filter(path=>!optional.includes(path))))
        .replace('__NORTH_DRIVE_OPTIONAL__',JSON.stringify(optional));
      await writeFile(resolve(out,'sw.js'),source);
    }
  };
}
export default defineConfig({base:'./',plugins:[northDriveRelease(),northDrivePwa()],build:{target:'es2022'}});
