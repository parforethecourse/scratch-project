const fs=require('node:fs'),path=require('node:path');const root=path.join(__dirname,'..');
fs.copyFileSync(path.join(root,'web/core.js'),path.join(root,'supabase/functions/data-caddy/core.js'));
fs.copyFileSync(path.join(root,'web/core.js'),path.join(root,'supabase/functions/watch-caddy/core.js'));
console.log('Shared validation synchronized.');
