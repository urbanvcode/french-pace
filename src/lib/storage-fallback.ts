// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * A browser can block storage outright (a locked-down or private window): even reading
 * `window.localStorage` throws. The app reads its settings from storage in dozens of places, so
 * instead of guarding each one, this small script in the root layout's head gives the page an
 * in-memory store in place of the blocked one. Every screen then loads with its defaults; what
 * is changed stays until the page is closed. It does nothing when storage works.
 */
export const STORAGE_FALLBACK_SCRIPT = `(function(){["localStorage","sessionStorage"].forEach(function(n){try{window[n].length}catch(e){var d={};try{Object.defineProperty(window,n,{configurable:true,value:{get length(){return Object.keys(d).length},key:function(i){return Object.keys(d)[i]||null},getItem:function(k){return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null},setItem:function(k,v){d[k]=String(v)},removeItem:function(k){delete d[k]},clear:function(){d={}}}})}catch(x){}}})})();`;
