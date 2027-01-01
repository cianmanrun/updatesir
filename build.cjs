require('esbuild').buildSync({
 entryPoints:['client/main.js'],bundle:true,minify:true,format:'iife',globalName:'HostChain',outfile:'chain.js',
 platform:'browser',target:'es2022',inject:['client/shim.js'],legalComments:'inline',
 define:{'process.env.NODE_ENV':'"production"',global:'globalThis'}
})
