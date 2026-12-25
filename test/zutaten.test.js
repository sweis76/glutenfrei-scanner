const t=require('node:test'),a=require('node:assert');const {markiere,bewerteFoto,bewerteFotos,findeAngabeGlutenfrei}=require('../zutaten.js');
const g=(text,sicher=95)=>({text,woerter:text.split(/\s+/).map(w=>({text:w,sicher}))});
const f=(name,text,soll,...x)=>t(name,()=>a.equal(bewerteFoto(g(text),...x).ergebnis,soll));
const m=(name,text,soll,o)=>t(name,()=>a.equal(markiere(text,o).filter(s=>s.art).map(s=>s.art[0]+':'+s.text).join('|'),soll));
f('weizen','Zutaten: Zucker, Weizenmehl, Salz','gluten');f('getrennt','Zutaten: Wei-\nzenmehl, Salz','gluten');
f('spuren','Zutaten: Tomaten, Salz. Kann Spuren von Gluten enthalten.','unklar');f('hafer','Zutaten: Hafer, Salz','unklar');
f('lesefehler','Zutaten: Zucker, Weizcnmehl, Salz','unklar');f('staerke','Zutaten: Weizenstärke, Salz','unklar');
f('widerspruch','Glutenfrei. Zutaten: Weizenmehl','unklar');f('sauber','Zutaten: Tomaten, Salz, Zucker','keine');
f('bestaetigt','Zutaten: Tomaten, Salz, Zucker','keine',{bestaetigt:true});
f('ohne anfang','Tomaten, Salz, Zucker','unklar');f('warnung bleibt','Zutaten: Tomaten, Salz','unklar',{warnung:'Spuren',bestaetigt:true});f('leer','','unklar');
f('buchweizen','Zutaten: Buchweizenmehl, Wasser, Salz','pruefen');f('hergestellt','Zutaten: Milch, Salz. Hergestellt in Bayern','pruefen');
t('unsicher gelesen',()=>a.equal(bewerteFoto(g('Zutaten: Tomaten, Salz',30)).ergebnis,'unklar'));
t('ein durchgang findet gluten',()=>a.equal(bewerteFotos([g('Zutaten: Tomaten, Salz'),g('x Gerstenmalz')],{bestaetigt:true}).ergebnis,'gluten'));
t('ein durchgang findet verdacht',()=>a.equal(bewerteFotos([g('Zutaten: Tomaten, Salz'),g('Hafer',10)],{bestaetigt:true}).ergebnis,'unklar'));
m('markierung','Wei- zenmehl, Buchweizen, Hafer. Kann Spuren von Weizen enthalten. Roggen','g:Weizenmehl|m:Hafer|m:Weizen|g:Roggen');
m('dunkel','dunkle Schokolade, geröstet','',{ausFoto:true});

// Angabe "glutenfrei" auf der Packung
const p=(name,text,soll,o={bestaetigt:true})=>t('packung: '+name,()=>a.equal(bewerteFotos([g(text)],o).ergebnis,soll));
const L='Zutaten: Maismehl, Zucker, Salz.';
p('angabe','Cerealien mit Füllung — glutenfrei — '+L,'packung');p('ohne rueckfrage','Riegel glutenfrei '+L,'packung',{});
p('hafer','Müsli — glutenfrei — Zutaten: Hafermehl glutenfrei, Zucker, Salz.','packung');
t('packung: haferhinweis',()=>a.match(bewerteFotos([g('Müsli — glutenfrei — Zutaten: Hafermehl, Zucker, Salz.')],{bestaetigt:true}).gruende.join(),/Hafer/));
p('nur hafer glutenfrei','Müsli Zutaten: Hafermehl glutenfrei, Zucker, Salz.','hafer');
p('weizenmehl schlaegt angabe','Riegel glutenfrei '+L+' Weizenmehl','unklar');
p('spuren schlagen angabe','Riegel glutenfrei '+L+' Kann Spuren von Weizen enthalten.','unklar');
p('spuren englisch','Riegel glutenfrei '+L+' May contain traces of wheat.','unklar');
p('gerstenmalz','Riegel glutenfrei Zutaten: Mais, Gerstenmalzextrakt, Salz','unklar');
p('malz','Riegel glutenfrei Zutaten: Mais, Malzextrakt, Salz','unklar');
p('lesefehler bleibt','Riegel glutenfrei Zutaten: Mais, Weizcnmehl, Salz','unklar');
p('datenbank warnt','Riegel glutenfrei '+L,'unklar',{bestaetigt:true,warnung:'Spuren'});
for(const s of ['Nicht glutenfrei.','Dieses Produkt ist nicht glutenfrei','Auch glutenfrei erhältlich','Glutenfrei backen leicht gemacht','Glutenfreie Rezepte im Netz','Mit glutenfreiem Hafer','Hafer glutenfrei','Glutenfrei seit 1967','Glutenfrei leben mit uns','Garantiert frei von Gluten','Unsere glutenfreien Produkte','Glutenfrei?','not gluten free','Kein glutenfrei'])
  t('keine angabe: '+s,()=>a.equal(findeAngabeGlutenfrei(s+' Zutaten: Mais, Salz'),false));
m('werbung','Frei von Gluten. Ohne Weizen. Wir verzichten immer auf Gluten. Mit Dinkel','g:Dinkel');
t('nicht garantiert',()=>a.equal(markiere('Wir können nicht garantieren, dass es frei von Gluten ist').some(s=>s.art),true));
p('mit englischer liste','Bits — glutenfrei — Zutaten: Maismehl, Hafermehl glutenfrei, Zucker, Salz. Hinweis: Glutenfreier Hafer. GB: Crispy breakfast cereals — gluten free — Ingredients: Cereal squares, corn flour, oat flour gluten fres, sugar, plant extract, carrot concentrate, natural flavour','packung');
p('gluten im englischen teil','Bits — glutenfrei — Zutaten: Maismehl, Zucker, Salz. Ingredients: wheat flour, sugar','unklar');
p('angabe nur englisch','Bits Zutaten: Maismehl, Zucker, Salz. GB: Crispy cereals — gluten free — Ingredients: corn flour, sugar','packung');
p('hafer vor englischer liste','Bits Zutaten: Hafermehl, Zucker, Salz mit oats gluten free. Ingredients: oat flour, sugar','unklar');
p('gluton free','Bits — glutenfrei — Zutaten: Maismehl, Zucker, Salz. Information: Gluton free oats may be tolerated','packung');
p('gluton allein ohne angabe','Bits Zutaten: Mais, Zucker, Gluton','unklar');
p('spuren von gluton','Bits — glutenfrei — Zutaten: Mais, Zucker. Kann Spuren von Gluton enthalten','unklar');
p('gemischter hafer','Müsli Zutaten: Hafermehl glutenfrei, Haferkleie, Salz.','unklar');
p('rezept','Glutenfreie Törtchen Zutaten für 6 Stück: 60 g Kokosöl, 200 g Weizenmehl. Zubereitung: Restliche Teigzutaten vermengen, die weiteren Zutaten unterrühren','unklar');
t('rezept: meldung',()=>a.match(bewerteFotos([g('Zutaten für 6 Stück: 60 g Kokosöl. Zubereitung: rühren')]).gruende[0],/Rezept/));
p('rezept neben echter liste','Zutaten für 6 Stück: 60 g Kokosöl. Zutaten: Mais, Weizenmehl','gluten');
const KOELLN='Produktinformationen\nGlutenfreies Vollkorn-Hafermüsli mit 10% Schokoladen- und 10% Vollmilchschokoladenblättchen\nsowie 3 % Haselnusskrokant\nZUTATEN: Vollkorn-Haferflocken glutenfrei (66%), Zucker, Kakaomasse^, Maisgrieß, Vollmilchpulver, Kakaobutter^, Quinoamehl, Reismehl, gehackte Haselnusskerne, Kakaopulver^, Süßmolkenpulver, Karamellsirup, Invertzuckersirup, Speisesalz, Emulgator Lecithine. ^ Rainforest Alliance-zertifiziert Selbstverständlich verwenden wir Glutenfreie Köllnflocken zart.\nKann Mandeln, Cashewkerne, Pekannüsse und Erdnuss enthalten.';
p('koelln',KOELLN,'packung');
t('koelln: haferhinweis',()=>a.match(bewerteFotos([g(KOELLN)]).gruende.join(),/Hafer/));
p('koelln mit weizen',KOELLN.replace('Zucker','Weizenmehl'),'unklar');
p('koelln mit spuren',KOELLN.replace('Mandeln','Weizen'),'unklar');
p('strich ist keine trennung','Mit Füllung\n- glutenfrei -\nZutaten: Mais, Zucker, Salz','packung');
p('falscher akzent','Zutaten: Mais, Zucker, WÉIZENMEHL, Salz','gluten');
p('getreide im namen','Weizenmischbrot Zutaten: Mais, Zucker, Salz','unklar');
p('ohne weizen im namen','Brot ohne Weizen Zutaten: Mais, Zucker, Salz','keine');
p('glutenhaltig davor','glutenhaltig/contient du gluten Zutaten: Wasser, Zucker, Salz','unklar');
for(const s of ['Entdecke unsere glutenfreien Müslis','Auch als glutenfreies Müsli','Rezept für glutenfreies Brot','Mit glutenfreien Haferflocken'])
  t('keine angabe: '+s,()=>a.equal(findeAngabeGlutenfrei(s+' Zutaten: Mais, Salz'),false));
// Ohne Rückfrage zählt jede Verneinung
for(const s of ['Leider nicht glutenfrei','NICHT GLUTENFREI','Nlcht glutenfrei','Glutenfrei: nein','Dieses Produkt ist nicht laktosefrei und auch nicht glutenfrei','Nicht für eine Ernährung ohne Gluten geeignet, nicht glutenfrei','Glutenfrei ist dieses Produkt nicht','Not gluten free','Gluten free: no','Dieses Produkt gilt nicht als ein im Sinne der Verordnung glutenfreies Brot','Kein glutenfreies Produkt','not a gluten-free food'])
  t('verneint: '+s,()=>a.notEqual(bewerteFotos([g(s+'. Zutaten: Maismehl, Zucker, Salz.')]).ergebnis,'packung'));
p('spuren vor der liste','Riegel glutenfrei. Kann Spuren von Weizen enthalten. '+L,'unklar',{});
p('spuren von gluten vor der liste','Riegel. Kann Spuren von Gluten enthalten. '+L,'unklar',{});
t('nachfrage: unsicheres wort',()=>{const x=g(L);x.woerter[1].sicher=60;a.equal(bewerteFotos([x]).ergebnis,'pruefen');a.equal(bewerteFotos([x],{bestaetigt:true}).ergebnis,'keine')});
p('nachfrage: zeile fehlt','Zutaten: Maismehl, Zucker, […] Salz','pruefen',{});
p('nachfrage: sehr kurz','Zutaten: Zucker, Aroma','pruefen',{});
m('hafer mit glutenfrei','Hafermehl\' glutenfrei 4 %, Zucker, glutenfreie Haferflocken, Haferkleie',"f:Hafermehl' glutenfrei|f:glutenfreie Haferflocken|m:Haferkleie",{ausFoto:true});
for(const s of ['Weizen-Hafermehl glutenfrei','glutenfreie Weizen-Haferflocken','Hafer-Weizenmehl glutenfrei'])t('weizen neben hafer: '+s,()=>a.ok(markiere(s,{ausFoto:true}).some(x=>x.art==='gluten')));
// Spargelglas: Tabelle neben der Liste
p('spargel','ZUTATEN:\nSpargel, Wasser,\nSpeisesalz,\nSäureregulator:\nCitronensäure.\n\n[…]\nKohlenhydrate\n\n*Referenzmenge für\neinen durchschnitt-\nlichen Erwachsenen (8400kJ/2000kcal)','keine',{});
p('spargel: tabelle mittendrin','ZUTATEN: Spargel, Wasser, NÄHRWERTE** Speisesalz, Säureregulator: Citronensure. *Referenzmenge für Kohlenhydrate einen durchschnittdavon: lichen Erwachsenen - Zucker (8400kJ/2000kcal) **bezogen auf das Salz abgetropfte Produkt […] Eiweiß','pruefen',{});
p('spuren hinter der tabelle','ZUTATEN: Spargel, Wasser, Speisesalz, Zucker.\n\nNährwerte Salz\n\nKann Spuren von Weizen enthalten','unklar',{});
p('gluten hinter der tabelle','ZUTATEN: Spargel, Wasser, Speisesalz, Zucker.\n\nNährwerte Salz\n\nWeizenmehl','gluten',{});
p('unlesbare zeile in der liste','ZUTATEN: Spargel, Wasser, Zucker,\n[…]\nSpeisesalz.\n\nNährwerte','pruefen',{});
const zeig=(name,text,soll)=>t('anzeige: '+name,()=>a.equal(bewerteFotos([g(text)]).stuecke.map(s=>s.text).join(''),soll));
zeig('ohne tabelle','ZUTATEN:\nSpargel, Wasser, Salz.\n\nKohlenhydrate\n\n*Referenzmenge für Erwachsene (8400kJ/2000kcal)','ZUTATEN: Spargel, Wasser, Salz.');
zeig('spuren bleiben','ZUTATEN: Spargel, Wasser, Salz.\n\nBrennwert 3 g. Kann Spuren von Weizen enthalten. Trocken lagern.','ZUTATEN: Spargel, Wasser, Salz. …  Kann Spuren von Weizen enthalten.');
zeig('liste ohne ende','ZUTATEN: Spargel, Wasser, NÄHRWERTE** Speisesalz, Zucker','ZUTATEN: Spargel, Wasser, NÄHRWERTE** Speisesalz, Zucker');
f('l statt i','Zutaten: Zucker, Welzenmehl, Salz','gluten');
