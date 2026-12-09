import fs from 'node:fs';
import {createHash} from 'node:crypto';
const dir='public/images/profiles-studio';
function dedicated(file) {
 const match = /^(\w+)-chainhalo-(\d+)\.avif$/.exec(file);
 if (!match) return false;
 const folder = 'public/images/paired-jewellery/bracelet/halo/'+match[1]+'/'+match[2];
 return ['yellow-profile-hd.avif','profile-metal.webp'].every(name => fs.existsSync(folder+'/'+name));
}
fs.writeFileSync('lib/profile-plates.json', JSON.stringify(Object.fromEntries(fs.readdirSync(dir).filter(f=>f.endsWith('.avif') && !dedicated(f)).sort().map(file=>[file.slice(0,-5),createHash('sha256').update(fs.readFileSync(dir+'/'+file)).digest('hex').slice(0,10)])),null,1)+'\n');
