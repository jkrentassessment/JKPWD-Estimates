const E=require('../docs/js/engine.js'),fs=require('fs');
const j=n=>JSON.parse(fs.readFileSync('../docs/data/'+n+'.json'));
const db=E.index({sor:j('sor'),basic:j('basic'),market:j('market'),carriage:j('carriage')});
function run(id,over={},quiet){const s=E.byId(id),p=Object.assign(E.defaults(s),over);const bad=E.validate(s,p);if(bad.length)console.log('BAD',bad);
 const m=E.generate(id,p,db),c=E.compute(m,db);
 const its=c.sections.flatMap(x=>x.items);
 const neg=its.filter(i=>i.qty<=0||!isFinite(i.amount)),nr=its.filter(i=>!i.rate);
 console.log(id,JSON.stringify(over),'items',its.length,'grand',Math.round(c.grand),JSON.stringify(m.facts),m.area?'per sqm '+Math.round(c.grand/m.area):'',m.per?m.per[0]+' '+Math.round(c.grand/m.per[1]):'','missing',c.missing,'neg',neg.map(i=>i.code+':'+i.qty),'norate',nr.map(i=>i.code));
 if(!quiet)for(const x of its)console.log('  ',x.code.padEnd(20),x.unit.padEnd(8),x.qty.toFixed(2).padStart(9),String(x.rate).padStart(9),Math.round(x.amount).toString().padStart(9),x.short.slice(0,45),'|',x.desc.slice(0,50));
 if(!quiet)console.log(c.totals,c.surplus);
}
run('lb');run('rw',{},false);run('drain');
for(const s of E.STRUCTURES){if(s.id!=='lb')run(s.id,{},true)}
run('lb',{roof:'flat',storeys:2,fmat:'stone',window:'9.10.5 [35 mm]',band:false,mix:'m30',exc:'mech'},true);run('lb',{roof:'cgionly',ver:'0',toilets:0},true);
run('rcc',{iwall:'half',roof:'flat'},true);for(const t of ['dry','pcc','rcc','crate'])run('rw',{type:t},true);for(const t of ['brick','stone','rcc'])run('drain',{type:t,cover:'full'},true);for(const t of ['half','stone','grill'])run('bw',{type:t},true);run('lane',{type:'paver',kerb:true},true);run('road',{surf:'16.41',prep:true},true);run('culv',{cells:2,mat:'pcc'},true);run('lb',{xs:"13', 11'6\"",ys:"12'"},true)
