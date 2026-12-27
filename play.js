'use strict';
// Installable on Android and iOS; the same Drive worker remains shared with TV.
if('serviceWorker' in navigator&&location.protocol==='https:'){
 navigator.serviceWorker.register('./orbit-drive-worker.js',{scope:'./'}).catch(()=>{});
}
