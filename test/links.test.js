const t=require('node:test'),a=require('assert'),{parseLink:p,parseTime:c}=require('../src/links');const I='dQw4w9WgXcQ';
t('links',()=>{for(const u of [I,'https://www.youtube.com/watch?v='+I+'&list=RD1','youtu.be/'+I+'?si=x','https://m.youtube.com/shorts/'+I,'https://www.youtube.com/live/'+I+'?feature=share','https://music.youtube.com/watch?v='+I,'youtube.com/embed/'+I])a.equal(p(u).id,I,u);
a.equal(p('https://youtu.be/'+I+'?t=1m30s').start,90);
for(const u of ['','hi there','https://vimeo.com/1','https://notyoutube.com/watch?v='+I,'https://youtube.com/playlist?list=WL','https://youtube.com/@me'])a.ok(p(u).error,u)});
t('playlists',()=>{a.deepEqual(p('https://youtube.com/playlist?list=PLab_1'),{id:null,start:0,list:'PLab_1'});a.equal(p('https://youtube.com/watch?v='+I+'&list=PLab').id,I)});
t('youtube music',()=>{a.equal(p('https://music.youtube.com/playlist?list=RDCLAK5uy_k').list,'RDCLAK5uy_k');a.equal(p('https://music.youtube.com/browse/VLPLabc').list,'PLabc');a.equal(p('https://music.youtube.com/watch?v='+I+'&list=RDAMVM'+I).list,undefined);a.equal(p('https://music.youtube.com/watch?v='+I+'&list=OLAK5uy_1').list,'OLAK5uy_1');a.ok(p('https://music.youtube.com/search?q=x').error)});
t('times',()=>{a.equal(c('1:30'),90);a.equal(c('1:02:03'),3723);a.equal(c('90'),90);a.equal(c('abc'),null)});
