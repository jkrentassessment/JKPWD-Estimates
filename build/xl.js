const E=require('../docs/js/engine.js'),fs=require('fs');require('../docs/js/excel.js');const X=require('../node_modules/exceljs');
const j=n=>JSON.parse(fs.readFileSync(__dirname+'/../docs/data/'+n+'.json'));
const db=E.index({sor:j('sor'),basic:j('basic'),market:j('market'),carriage:j('carriage')}),AN=j('analysis');
(async()=>{fs.mkdirSync('/tmp/xl',{recursive:true});const exp={};
db.an=AN.a;const cases=E.STRUCTURES.filter(s=>s.id!=='custom'&&!s.hidden).map(s=>[s.id,{}]);cases.push(['rw',{type:'crate'},'crate']);
for(const [id,o,tag] of cases){const m=E.generate(id,Object.assign(E.defaults(E.byId(id)),o),db);m.title='Test '+id;m.office='PW(R&B) Division';m.set.factorS=1.0345;m.set.elec=10;m.set.phe=5;m.set.lumps=[{name:'Site development',amt:50000}];if(id==='rcc'||id==='lb'){m.set.basis.Labour=10;m.set.basis.br['0367']=8000}
 if(id==='lb')m.sections[0].items.push({t:'M',code:'MR-1',short:'chair',rows:[E.R('x',2)]},{t:'M',code:'MR-7',short:'track',rows:[E.R('x',3)]},{t:'M',code:'MR-14',short:'curtain',rows:[E.R('x',1)]},{t:'M',code:'MR-16',short:'tile',rows:[E.R('x',10)]});
 const c=E.compute(m,db);const n=tag||id;exp[n]={grand:c.grand,civil:c.civil};await E.workbook(X,m,db,AN).xlsx.writeFile('/tmp/xl/'+n+'.xlsx');}
fs.writeFileSync('/tmp/xl/exp.json',JSON.stringify(exp));console.log('ok')})();
