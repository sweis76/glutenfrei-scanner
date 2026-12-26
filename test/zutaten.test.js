const t=require('node:test'),a=require('node:assert');const {bewerteFotoReihe,findeFotofehler,markiere,bewerteFoto,bewerteFotos,findeAngabeGlutenfrei,klingtNachGetreide}=require('../zutaten.js');
const g=(text,sicher=95)=>({text,woerter:text.split(/\s+/).map(w=>({text:w,sicher}))});
const f=(name,text,soll,...x)=>t(name,()=>a.equal(bewerteFoto(g(text),...x).ergebnis,soll));
const m=(name,text,soll,o)=>t(name,()=>a.equal(markiere(text,o).filter(s=>s.art).map(s=>s.art[0]+':'+s.text).join('|'),soll));
f('weizen','Zutaten: Zucker, Weizenmehl, Salz','gluten');f('getrennt','Zutaten: Wei-\nzenmehl, Salz','gluten');
f('spuren','Zutaten: Tomaten, Salz. Kann Spuren von Gluten enthalten.','spuren');f('hafer','Zutaten: Hafer, Salz','normalhafer');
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
p('spuren hinter der tabelle','ZUTATEN: Spargel, Wasser, Speisesalz, Zucker.\n\nNährwerte Salz\n\nKann Spuren von Weizen enthalten','spuren',{});
p('gluten hinter der tabelle','ZUTATEN: Spargel, Wasser, Speisesalz, Zucker.\n\nNährwerte Salz\n\nWeizenmehl','gluten',{});
p('unlesbare zeile in der liste','ZUTATEN: Spargel, Wasser, Zucker,\n[…]\nSpeisesalz.\n\nNährwerte','pruefen',{});
const zeig=(name,text,soll)=>t('anzeige: '+name,()=>a.equal(bewerteFotos([g(text)]).stuecke.map(s=>s.text).join(''),soll));
zeig('ohne tabelle','ZUTATEN:\nSpargel, Wasser, Salz.\n\nKohlenhydrate\n\n*Referenzmenge für Erwachsene (8400kJ/2000kcal)','ZUTATEN: Spargel, Wasser, Salz.');
zeig('spuren bleiben','ZUTATEN: Spargel, Wasser, Salz.\n\nBrennwert 3 g. Kann Spuren von Weizen enthalten. Trocken lagern.','ZUTATEN: Spargel, Wasser, Salz. …  Kann Spuren von Weizen enthalten.');
zeig('liste ohne ende','ZUTATEN: Spargel, Wasser, NÄHRWERTE** Speisesalz, Zucker','ZUTATEN: Spargel, Wasser, NÄHRWERTE** Speisesalz, Zucker');
f('l statt i','Zutaten: Zucker, Welzenmehl, Salz','gluten');
// Popcorn: Anleitung direkt hinter der Liste
const POP='Popcorn-Mais für die Mikrowelle, gezuckert\nZutaten: Maiskörner 69 %, Zucker 21%, Palmfett.\n';
const ANL='1. Äußere Verpackung entfernen – Beutel auseinanderfalten.\nBeutel flach mit der Vorderseite nach unten in die Mitte des Mikrowellenherdes legen.';
p('popcorn',POP+'Zubereitung:\n'+ANL,'keine',{});
p('anleitung ohne ueberschrift',POP+ANL,'keine',{});
zeig('popcorn',POP+'Zubereitung:\n'+ANL,'Zutaten: Maiskörner 69 %, Zucker 21%, Palmfett. ');
zeig('fliesstext',POP+ANL,'Zutaten: Maiskörner 69 %, Zucker 21%, Palmfett. ');
p('spuren hinter anleitung',POP+'Zubereitung:\n'+ANL+' Kann Spuren von Weizen enthalten.','spuren',{});
p('gluten hinter anleitung',POP+ANL+' Enthält Weizenmehl.','gluten',{});
p('hafer hinter anleitung',POP+ANL+' Mit Haferflocken servieren.','unklar',{});
p('zubereitung in der liste','Zutaten: Fruchtzubereitung (Erdbeeren, Zucker), Milch, Joghurtkulturen.','keine',{});
p('kurze liste vollstaendig','Zutaten: Mais, Salz.','keine',{});
t('undeutlicher satz bleibt in der liste',()=>{const x=g('Zutaten: Mais, Zucker, Salz. Rogqmhl Wizzan Grstnm Sirpu Extrkt');for(const w of x.woerter.slice(4))w.sicher=70;a.equal(['pruefen','unklar'].includes(bewerteFotos([x]).ergebnis),true)});
// Rückseite mit Werbung und Rezept, ohne Zutatenliste
const WERB='Allen, die kein Gluten essen können oder möchten, bieten Glutenfreie Flocken oder Glutenfreies Hafer-Müsli Schoko viele Möglichkeiten. Um eine Vermischung mit anderen Getreidearten zu vermeiden, gehen wir mit Sorgfalt vor.\n';
const REZ='Zutaten für 6 Stück:\n60 g Kokosöl, 75 g gemahlene Mandeln.\nZubereitung:\nBackzeit: ca. 15 Minuten';
const nur=(text,s)=>bewerteFotos([g(text,s)]);
t('rezept: kein text, mit hinweis',()=>{const e=nur(WERB+REZ);a.equal(e.ergebnis,'unklar');a.equal(e.ohneListe,true);a.ok(e.gruende.some(x=>x.includes('„Glutenfreies Hafer-Müsli“')))});
t('rezept: unsicher gelesen, kein hinweis',()=>a.ok(!nur(WERB+REZ,80).gruende.some(x=>x.includes('Hafer-Müsli'))));
t('rezept: weizen wird genannt',()=>{const e=nur(WERB+REZ+' 100 g Weizenmehl');a.equal(e.ergebnis,'unklar');a.ok(e.gruende.some(x=>x.includes('Weizenmehl')));a.ok(!e.gruende.some(x=>x.includes('Hafer-Müsli')))});
t('rezept: spuren zählen',()=>{const e=nur(REZ+'. Kann Spuren von Weizen enthalten.');a.equal(e.fund,true);a.ok(e.gruende[0].includes('Spuren'))});
t('rezept: warnung der datenbank bleibt',()=>a.ok(bewerteFotos([g(REZ)],{warnung:'W'}).gruende.includes('W')));
p('werbung ohne rezept',WERB,'unklar',{});
m('kein gluten','kein Gluten, ohne Gluten','',{ausFoto:true});
for(const s of ['nicht frei von Gluten','nicht ohne Gluten','Enthält Gluten','kein Weizengluten'])t('gluten bleibt: '+s,()=>a.ok(markiere(s,{ausFoto:true}).some(x=>x.art==='gluten')));
// Krustenschinken: Herstelleradresse hinter der Liste
const SCH='Zutaten: Schweinefleisch, Schweinespeck, Meersalz, Dextrose, Gewürze.\nKann Spuren von Senf und Sellerie enthalten.\n\n';
p('adresse nordenhamer',SCH+'Könecke Fleischwarenfabrik GmbH & Co. KG · Nordenhamer Str. 141 · DE-27751 Delmenhorst','keine',{});
p('adresse hafen',SCH+'Muster GmbH, Am Hafen 3, Bremen','keine',{});
p('serviertipp',SCH+'Schmeckt besonders gut auf frischem Brot oder zu Nudeln.','keine',{});
p('verlesener weizen hinter der liste',SCH+'Enthält Weizcnmehl.','unklar',{});
p('zweite liste hinter der ersten',SCH+'Panade: Paniermehl, Salz, Rapsöl, Gewürze.','unklar',{});
p('hafer hinter der liste',SCH+'Mit Haferflocken servieren.','unklar',{});
p('hafen in der liste','Zutaten: Wasser, Hafen 10 %, Salz, Rapsöl.','unklar',{});
p('paniermehl in der liste','Zutaten: Fleisch, Paniermehl, Salz.','unklar',{});
p('haferzubereitung','Zutaten: Rapsöl, Haferzubereitung 21 % (Wasser, glutenfreier Hafer, Sonnenblumenöl), Speisesalz.','hafer',{});
p('haferzubereitung mit anderem hafer','Zutaten: Rapsöl, Haferzubereitung (Wasser, glutenfreier Hafer, Haferkleie), Speisesalz.','unklar',{});
p('haferzubereitung ohne angabe','Zutaten: Rapsöl, Haferzubereitung (Wasser, Hafer), Speisesalz.','normalhafer',{});
p('verlesene ueberschrift','Frischkäse. Zuten:Entrahmte Milch, Salz, mikrobielles Lab.','keine',{});
for(const w of ['Nordenhamer','Elisabethufer','vorheizen','Weißenfels','Weißenstephan','WeiBenfels','weißen','weiße','Seehasenrogen','Bremerhafen'])t('kein getreide: '+w,()=>a.equal(klingtNachGetreide(w),false));
for(const w of ['Weizcn','Weißenmehl','Vollkornwcizenmehl','Vollkomweizcn','ausWeizcnmehl','Hartweizcngrieß','Rogqen','Roggcnmehl','Gerstc','Gerslenmalz','Dinkcl','Hafcrflocken','Vollkornhafcr','Glutcn','VVeizcn','Weizonstärke'])t('verlesenes getreide: '+w,()=>a.equal(klingtNachGetreide(w),true));

// Eigene Ergebnisse für normalen Hafer und Spuren (v18)
p('hafer mit spuren','Zutaten: Hafer, Salz, Zucker. Kann Spuren von Weizen enthalten.','normalhafer',{});
p('hafer und weizen','Zutaten: Hafer, Weizenmehl, Salz.','gluten',{});
p('hafer, irgendwo glutenfrei','Auch glutenfrei erhältlich. Zutaten: Hafer, Salz, Zucker.','unklar',{});
p('hafer ohne liste','Leckerer Haferdrink','unklar',{});
p('spuren und mehl','Zutaten: Mehl, Salz, Zucker. Kann Spuren von Gluten enthalten.','unklar',{});
p('spuren und verlesener weizen','Zutaten: Weizcnmehl, Salz, Zucker. Kann Spuren von Gluten enthalten.','unklar',{});
p('spuren ohne liste','Kann Spuren von Weizen enthalten.','unklar',{});
p('spuren trotz glutenfrei','Glutenfrei. Zutaten: Mais, Salz, Zucker. Kann Spuren von Weizen enthalten.','unklar',{});
p('zutatenliste als wort','Haferbrot. Zutatenliste: Haferkerne, Wasser, Leinsamen, Salz.','normalhafer',{});

// Wein (Svens Primitivo, 26.12.2026)
const WEIN='SALENTO PRIMITIVO INDICAZIONE GEOGRAFICA TIPICA 2020\n\nSo entsteht ein weicher, fülliger und außergewöhnlich aromatischer Wein, mit Aromen von Brombeeren, Kirschen und Waldfrüchten. Seine Geschmacksdichte macht ihn zum optimalen Begleiter von Pasta, Fleischgerichten und Käse.\n\n75 cl 13% vol\n\nEnthält Sulfite, Contains Sulphites';
p('wein',WEIN,'wein',{});
p('wein mit weizen',WEIN+', Weizen','gluten',{});
p('wein mit gluten',WEIN+'. Enthält Gluten.','gluten',{});
p('wein mit spuren',WEIN+'. Kann Spuren von Weizen enthalten.','unklar',{});
p('wein ohne sulfite',WEIN.replace(/Enthält.*/,''),'unklar',{});
p('wein ohne alkohol',WEIN.replace('13% vol',''),'unklar',{});
p('wein: warnung der datenbank',WEIN,'unklar',{warnung:'Spuren'});
for(const x of ['Glühwein','Weinschorle','aromatisiertes weinhaltiges Getränk','Wermut','Biermischgetränk','Sangria','mit natürlichem Aroma','Weinbrand','Pfirsichgeschmack'])p('kein wein: '+x,x+'\n\n'+WEIN,'unklar',{});
t('kein wein: nur ein durchgang liest es',()=>a.equal(bewerteFotos([g(WEIN),g('Glühwein '+WEIN)]).ergebnis,'unklar'));
p('dazu passt brot, keine liste','Passt zu Brot und Pasta.','unklar',{});
m('dazu passt pasta','Der Käse passt gut zu Pasta. Mit Brot.','m:Brot',{ausFoto:true,ohneListe:true});

// Mehrere Fotos derselben Liste
const O1='Zutaten: Tomaten, Zucker, Salz, Sonnenblumenöl, Zwiebeln, Knob',O2='Salz, Sonnenblumenöl, Zwiebeln, Knoblauch, Pfeffer, Essig.',O3='Zucker, Salz, Sonnenblumenöl, Zwiebeln, Weizenmehl, Essig.';
const mit=(text,rand,mehr)=>({...g(text),liste:{unten:rand==='unten',amRand:rand==='seite'?[text]:[],schaerfe:.4,schrift:40,gefunden:/zutat/i.test(text),...mehr},unlesbar:0});
const r=(name,fotos,soll)=>t('reihe: '+name,()=>a.equal(bewerteFotoReihe(fotos).ergebnis,soll));
r('oben allein ist nicht genug',[[mit(O1,'unten')]],'pruefen');
r('zwei stuecke',[[mit(O1,'unten')],[mit(O2,null)]],'keine');
r('andere reihenfolge',[[mit(O2,null)],[mit(O1,'unten')]],'keine');
r('gluten auf dem zweiten',[[mit(O1,'unten')],[mit(O3,null)]],'gluten');
r('ohne ueberlappung',[[mit(O1,'unten')],[mit('Pfeffer, Essig, Senf.',null)]],'pruefen');
r('zweites wieder abgeschnitten',[[mit(O1,'unten')],[mit('Salz, Sonnenblumenöl, Zwiebeln, Knoblauch, Pfeffer','unten')]],'pruefen');
r('seitlich abgeschnitten',[[mit(O1+'.','seite')]],'pruefen');
r('rand nur bei der anleitung',[[{...mit('Zutaten: Tomaten, Zucker, Salz, Essig. Mindestens haltbar bis: siehe Deckel',null),liste:{amRand:['Mindestens haltbar bis: siehe Deckel']}}]],'keine');
r('neues ganzes foto',[[mit(O1,'seite')],[mit('Zutaten: Tomaten, Zucker, Salz, Essig.',null)]],'keine');
r('spuren auf dem zweiten',[[mit(O1,'unten')],[mit(O2+' Kann Spuren von Weizen enthalten.',null)]],'spuren');
const q=(name,l,soll)=>t('fotofehler: '+name,()=>a.equal(findeFotofehler([l],bewerteFotos([l]))?.titel,soll));
q('unten',mit(O1,'unten'),'Liste abgeschnitten');q('seite',mit(O1,'seite'),'Liste abgeschnitten');
q('anfang',mit('Tomaten, Zucker, Salz, Sonnenblumenöl, Zwiebeln, Essig.',null),'Anfang der Liste fehlt');
q('nichts',mit('',null),'Kein Text zu erkennen');
q('unscharf',mit('Tom ein Zuk',null,{schaerfe:.1}),'Foto ist unscharf');q('klein',mit('Tom ein Zuk',null,{schaerfe:.1,schrift:12}),'Schrift zu klein');
q('gutes foto',mit('Zutaten: Tomaten, Zucker, Salz.',null),undefined);
q('unscharf, aber gluten gefunden',mit('Zutaten: Weizenmehl, Salz.',null,{schaerfe:.1}),undefined);
r('endet am bildrand mit punkt',[[mit(O1.replace(/, Knob$/,'.'),'unten')]],'pruefen');
r('am bildrand, danach folgt noch text',[[mit('Zutaten: Tomaten, Zucker, Salz, Essig. Mindestens haltbar bis: siehe Deckel','unten')]],'keine');
