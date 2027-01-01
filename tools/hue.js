/*
   File:        hue.js
   Created:     2026-12-30 07:29, by Mark Storey & Claude
   Modified:    2027-01-02 06:51
   Description: A colour by meaning, so the same kind of thing has the same colour everywhere
*/
const R=[
['rose','lock|key|shield|ban|wall|user-x|triangle-alert|octagon|circle-x|mask|scale|fingerprint|lamp|server-crash|bug|trash|heart|globe-lock|funnel|warning'],
['violet','users?$|user-|contact|id-card|book-user|badge-check|languages|handshake'],
['blue','chart-spline|globe|earth|network|cable|ethernet|router|route|waypoints|shuffle|plug|phone|radio|radar|cloud|map|monitor|smartphone|log-in|log-out|link|arrow-right-left'],
['amber','memory|drive|folder|archive|save|disc|usb|layers|chart-pie|copy|files?$|file-|sticky|printer|download'],
['pink','mail|inbox|send|forward|reply|message|palette|paint|swatch|sparkles|wand|image|camera'],
['green','package|blocks|puzzle|play|circle-check|^check|square-check|refresh|circle-arrow|upgrade|feather|list-checks|power'],
['orange','clock|calendar|timer|history|gauge|activity|chart|percent|zap|alarm|traffic|pulse|pause|rewind'],
['indigo','terminal|code|database|table|scroll|book|text|type|barcode|binary|search|help|clipboard|list'],
['teal','.']];
module.exports=g=>R.find(([,r])=>new RegExp('(^|-)('+r+')').test(g))[0];
