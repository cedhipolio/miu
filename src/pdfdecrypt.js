/* =================================================================================================
   v1.112 — AN ENCRYPTED PDF IS UNLOCKED AS IT OPENS
   Ced: "PDF EXPORT FAILED: INPUT DOCUMENT TO `PDFDOCUMENT.LOAD` IS ENCRYPTED … error when exporting in
   Miu" — with "Final Construction Drawings.pdf", an AES-256 (R6) file that opens without a password but
   carries the standard security handler: an "owner password" that restricts editing and printing.
   pdf.js reads such a file (it decrypts as it renders), so it opened and could be marked up — and then the
   export, which rebuilds the file with pdf-lib, was refused: pdf-lib does not decrypt. Loading it anyway
   (`ignoreEncryption`) does not help: every string and stream is still ciphertext, and this file keeps
   most of its objects in encrypted object streams that pdf-lib cannot even parse.
   So the file is decrypted ONCE, when it opens, and everything after — the page render, the redline
   detach, the export, the hand-over to the other tool — works on a plain PDF:
     1. the security handler's file key from the empty user password (RC4 40–128, AES-128, AES-256;
        revisions 2 to 6 — what Acrobat and every CAD/office exporter write);
     2. the object streams decrypted in the raw bytes, so pdf-lib can parse the file;
     3. every other string and stream decrypted through pdf-lib, the /Encrypt entry dropped, and the
        file saved plain.
   A file that needs a password to OPEN is not one pdf.js would have shown either; it is left as it is
   and the export says so plainly. Nothing is sent anywhere — it all happens in the page.
   ================================================================================================= */
const MIU_DECRYPT=(function(){
  "use strict";
  /* ---------------- bytes ---------------- */
  const u8=b=>b instanceof Uint8Array?b:new Uint8Array(b);
  const cat=(...a)=>{ let n=0; a.forEach(x=>n+=x.length); const o=new Uint8Array(n); let p=0; a.forEach(x=>{ o.set(x,p); p+=x.length; }); return o; };
  const latin1=b=>{ let s=""; for(let i=0;i<b.length;i+=0x8000)s+=String.fromCharCode.apply(null,b.subarray(i,i+0x8000)); return s; };
  const fromLatin1=s=>{ const o=new Uint8Array(s.length); for(let i=0;i<s.length;i++)o[i]=s.charCodeAt(i)&255; return o; };
  const PAD=fromLatin1("\x28\xBF\x4E\x5E\x4E\x75\x8A\x41\x64\x00\x4E\x56\xFF\xFA\x01\x08\x2E\x2E\x00\xB6\xD0\x68\x3E\x80\x2F\x0C\xA9\xFE\x64\x53\x69\x7A");

  /* ---------------- MD5 ---------------- */
  function md5(msg){
    msg=u8(msg);
    const K=new Int32Array(64), S=[7,12,17,22,7,12,17,22,7,12,17,22,7,12,17,22,5,9,14,20,5,9,14,20,5,9,14,20,5,9,14,20,
      4,11,16,23,4,11,16,23,4,11,16,23,4,11,16,23,6,10,15,21,6,10,15,21,6,10,15,21,6,10,15,21];
    for(let i=0;i<64;i++)K[i]=Math.floor(Math.abs(Math.sin(i+1))*4294967296)|0;
    const ml=msg.length, nb=((ml+8)>>>6)+1, buf=new Uint8Array(nb*64); buf.set(msg); buf[ml]=0x80;
    const bits=ml*8; for(let i=0;i<8;i++)buf[nb*64-8+i]=Math.floor(bits/Math.pow(2,8*i))&255;
    let a0=0x67452301|0,b0=0xefcdab89|0,c0=0x98badcfe|0,d0=0x10325476|0;
    const M=new Int32Array(16);
    for(let b=0;b<nb;b++){
      for(let i=0;i<16;i++){ const o=b*64+i*4; M[i]=buf[o]|(buf[o+1]<<8)|(buf[o+2]<<16)|(buf[o+3]<<24); }
      let A=a0,B=b0,C=c0,D=d0;
      for(let i=0;i<64;i++){
        let F,g;
        if(i<16){ F=(B&C)|(~B&D); g=i; } else if(i<32){ F=(D&B)|(~D&C); g=(5*i+1)&15; }
        else if(i<48){ F=B^C^D; g=(3*i+5)&15; } else { F=C^(B|~D); g=(7*i)&15; }
        F=(F+A+K[i]+M[g])|0; A=D; D=C; C=B; B=(B+((F<<S[i])|(F>>>(32-S[i]))))|0;
      }
      a0=(a0+A)|0; b0=(b0+B)|0; c0=(c0+C)|0; d0=(d0+D)|0;
    }
    const out=new Uint8Array(16); [a0,b0,c0,d0].forEach((v,i)=>{ for(let j=0;j<4;j++)out[i*4+j]=(v>>>(8*j))&255; });
    return out;
  }
  /* ---------------- RC4 ---------------- */
  function rc4(key,data){
    const s=new Uint8Array(256); for(let i=0;i<256;i++)s[i]=i;
    for(let i=0,j=0;i<256;i++){ j=(j+s[i]+key[i%key.length])&255; const t=s[i]; s[i]=s[j]; s[j]=t; }
    const out=new Uint8Array(data.length);
    for(let k=0,i=0,j=0;k<data.length;k++){ i=(i+1)&255; j=(j+s[i])&255; const t=s[i]; s[i]=s[j]; s[j]=t; out[k]=data[k]^s[(s[i]+s[j])&255]; }
    return out;
  }
  /* ---------------- AES (128/256), CBC, both ways — table-driven, 32-bit words ---------------- */
  const SB=new Uint8Array(256), ISB=new Uint8Array(256);
  const TE=[new Uint32Array(256),new Uint32Array(256),new Uint32Array(256),new Uint32Array(256)];
  const TD=[new Uint32Array(256),new Uint32Array(256),new Uint32Array(256),new Uint32Array(256)];
  (function(){
    /* the S-box from GF(2^8) inverses and the affine map, then the four round tables from it */
    let p=1,q=1;
    do{ p=p^((p<<1)&255)^(p&0x80?0x1b:0);
        q^=q<<1; q^=q<<2; q^=q<<4; q&=255; if(q&0x80)q^=0x09;
        const x=q^((q<<1|q>>7)&255)^((q<<2|q>>6)&255)^((q<<3|q>>5)&255)^((q<<4|q>>4)&255)^0x63;
        SB[p]=x; ISB[x]=p; }while(p!==1);
    SB[0]=0x63; ISB[0x63]=0;
    const xt=b=>((b<<1)^(b&0x80?0x1b:0))&255;
    const mul=(a,b)=>{ let r=0; while(b){ if(b&1)r^=a; a=xt(a); b>>=1; } return r; };
    const rotr=(v,n)=>((v>>>n)|(v<<(32-n)))>>>0;
    for(let i=0;i<256;i++){
      const s=SB[i], e=((mul(s,2)<<24)|(s<<16)|(s<<8)|mul(s,3))>>>0;
      const v=ISB[i], dd=((mul(v,14)<<24)|(mul(v,9)<<16)|(mul(v,13)<<8)|mul(v,11))>>>0;
      for(let r=0;r<4;r++){ TE[r][i]=rotr(e,8*r); TD[r][i]=rotr(dd,8*r); }
    }
  })();
  function expand(key){
    const nk=key.length>>2, nr=nk+6, n=4*(nr+1), ek=new Uint32Array(n), dk=new Uint32Array(n);
    for(let i=0;i<nk;i++)ek[i]=(key[4*i]<<24|key[4*i+1]<<16|key[4*i+2]<<8|key[4*i+3])>>>0;
    let rcon=1;
    for(let i=nk;i<n;i++){
      let t=ek[i-1];
      if(i%nk===0){ t=(SB[t>>>16&255]<<24|SB[t>>>8&255]<<16|SB[t&255]<<8|SB[t>>>24])^(rcon<<24); rcon=(rcon<<1)^(rcon&0x80?0x11b:0); }
      else if(nk>6&&i%nk===4){ t=SB[t>>>24]<<24|SB[t>>>16&255]<<16|SB[t>>>8&255]<<8|SB[t&255]; }
      ek[i]=(ek[i-nk]^t)>>>0;
    }
    /* the decryption schedule: rounds reversed, the inner ones through InvMixColumns */
    for(let j=0;j<n;j++){
      const t=ek[n-(j&~3)-4+(j&3)]; /* round order reversed, words kept in order */
      if(j<4||j>=n-4)dk[j]=t;
      else dk[j]=(TD[0][SB[t>>>24]]^TD[1][SB[t>>>16&255]]^TD[2][SB[t>>>8&255]]^TD[3][SB[t&255]])>>>0;
    }
    return {ek,dk,nr};
  }
  function crypt(K,inp,io,out,oo,dec){
    const k=dec?K.dk:K.ek, T=dec?TD:TE, S=dec?ISB:SB, nr=K.nr;
    let a=(inp[io]<<24|inp[io+1]<<16|inp[io+2]<<8|inp[io+3])^k[0],
        b=(inp[io+4]<<24|inp[io+5]<<16|inp[io+6]<<8|inp[io+7])^k[1],
        c=(inp[io+8]<<24|inp[io+9]<<16|inp[io+10]<<8|inp[io+11])^k[2],
        d=(inp[io+12]<<24|inp[io+13]<<16|inp[io+14]<<8|inp[io+15])^k[3];
    const T0=T[0],T1=T[1],T2=T[2],T3=T[3]; let p=4;
    for(let r=1;r<nr;r++){
      let a2,b2,c2;
      if(!dec){ a2=T0[a>>>24]^T1[b>>>16&255]^T2[c>>>8&255]^T3[d&255]^k[p];
        b2=T0[b>>>24]^T1[c>>>16&255]^T2[d>>>8&255]^T3[a&255]^k[p+1];
        c2=T0[c>>>24]^T1[d>>>16&255]^T2[a>>>8&255]^T3[b&255]^k[p+2];
        d=T0[d>>>24]^T1[a>>>16&255]^T2[b>>>8&255]^T3[c&255]^k[p+3]; }
      else { a2=T0[a>>>24]^T1[d>>>16&255]^T2[c>>>8&255]^T3[b&255]^k[p];
        b2=T0[b>>>24]^T1[a>>>16&255]^T2[d>>>8&255]^T3[c&255]^k[p+1];
        c2=T0[c>>>24]^T1[b>>>16&255]^T2[a>>>8&255]^T3[d&255]^k[p+2];
        d=T0[d>>>24]^T1[c>>>16&255]^T2[b>>>8&255]^T3[a&255]^k[p+3]; }
      a=a2; b=b2; c=c2; p+=4;
    }
    const w=dec?[[a,d,c,b],[b,a,d,c],[c,b,a,d],[d,c,b,a]]:[[a,b,c,d],[b,c,d,a],[c,d,a,b],[d,a,b,c]];
    for(let i=0;i<4;i++){ const q=w[i];
      const v=(S[q[0]>>>24]<<24|S[q[1]>>>16&255]<<16|S[q[2]>>>8&255]<<8|S[q[3]&255])^k[p+i];
      out[oo+4*i]=v>>>24; out[oo+4*i+1]=v>>>16&255; out[oo+4*i+2]=v>>>8&255; out[oo+4*i+3]=v&255; }
  }
  function cbcEnc(key,iv,data){          /* no padding: data is a whole number of blocks */
    const K=expand(key), out=new Uint8Array(data.length), blk=new Uint8Array(16); let prev=iv, po=0;
    for(let o=0;o<data.length;o+=16){ for(let i=0;i<16;i++)blk[i]=data[o+i]^prev[po+i]; crypt(K,blk,0,out,o,false); prev=out; po=o; }
    return out;
  }
  function cbcDec(key,iv,data,unpad){
    const K=expand(key), n=data.length-(data.length%16), out=new Uint8Array(n);
    for(let o=0;o<n;o+=16){ crypt(K,data,o,out,o,true);
      if(o===0)for(let i=0;i<16;i++)out[i]^=iv[i]; else for(let i=0;i<16;i++)out[o+i]^=data[o-16+i]; }
    if(unpad&&n){ const p=out[n-1]; if(p>=1&&p<=16){ let ok=true; for(let i=n-p;i<n;i++)if(out[i]!==p){ ok=false; break; } if(ok)return out.subarray(0,n-p); } }
    return out;
  }
  /* ---------------- SHA-2, through the page's own crypto ---------------- */
  async function sha(bits,data){
    const c=(typeof crypto!=="undefined"&&crypto.subtle)?crypto.subtle:null;
    if(!c)throw new Error("this browser offers no SHA-2 here (crypto.subtle), which an AES-256 PDF needs");
    return new Uint8Array(await c.digest("SHA-"+bits,data));
  }
  /* ISO 32000-2 algorithm 2.B (R6); R5 is a single SHA-256 */
  async function hash2B(pwd,salt,udata,R){
    let K=await sha(256,cat(pwd,salt,udata));
    if(R<6)return K;
    for(let i=0;;i++){
      const one=cat(pwd,K,udata), K1=new Uint8Array(one.length*64); for(let j=0;j<64;j++)K1.set(one,j*one.length);
      const E=cbcEnc(K.subarray(0,16),K.subarray(16,32),K1);
      let m=0; for(let j=0;j<16;j++)m+=E[j];
      K=await sha([256,384,512][m%3],E);
      if(i>=63&&E[E.length-1]<=i-32)break;
    }
    return K.subarray(0,32);
  }

  /* ---------------- a small reader for the objects we need to see in the raw file ---------------- */
  const WS=c=>c===32||c===10||c===13||c===9||c===12||c===0;
  const DELIM="()<>[]{}/%";
  function parse(S,p){
    const skip=()=>{ for(;;){ while(p<S.length&&WS(S.charCodeAt(p)))p++; if(S[p]==="%"){ while(p<S.length&&S[p]!=="\n"&&S[p]!=="\r")p++; } else break; } };
    function val(){
      skip();
      const c=S[p];
      if(c==="<"&&S[p+1]==="<"){ p+=2; const d={}; for(;;){ skip(); if(S[p]===">"&&S[p+1]===">"){ p+=2; return {t:"dict",v:d}; }
          const k=val(); if(!k||k.t!=="name")throw new Error("bad dict at "+p); d[k.v]=val(); } }
      if(c==="["){ p++; const a=[]; for(;;){ skip(); if(S[p]==="]"){ p++; return {t:"arr",v:a}; } a.push(val()); } }
      if(c==="/"){ p++; let s=""; while(p<S.length&&!WS(S.charCodeAt(p))&&DELIM.indexOf(S[p])<0){ s+=S[p]; p++; }
        return {t:"name",v:s.replace(/#([0-9A-Fa-f]{2})/g,(_,h)=>String.fromCharCode(parseInt(h,16)))}; }
      if(c==="("){ p++; let depth=1, out=[];
        while(p<S.length){ const ch=S[p++];
          if(ch==="\\"){ const e=S[p++];
            if(e==="n")out.push(10); else if(e==="r")out.push(13); else if(e==="t")out.push(9); else if(e==="b")out.push(8); else if(e==="f")out.push(12);
            else if(e==="\r"){ if(S[p]==="\n")p++; } else if(e==="\n"){}
            else if(e>="0"&&e<="7"){ let o=e; for(let k=0;k<2&&S[p]>="0"&&S[p]<="7";k++)o+=S[p++]; out.push(parseInt(o,8)&255); }
            else out.push(e.charCodeAt(0)&255); }
          else if(ch==="("){ depth++; out.push(40); }
          else if(ch===")"){ if(--depth===0)break; out.push(41); }
          else out.push(ch.charCodeAt(0)&255); }
        return {t:"str",v:new Uint8Array(out)}; }
      if(c==="<"){ p++; let h=""; while(p<S.length&&S[p]!==">"){ if(/[0-9A-Fa-f]/.test(S[p]))h+=S[p]; p++; } p++;
        if(h.length%2)h+="0"; const o=new Uint8Array(h.length/2); for(let i=0;i<o.length;i++)o[i]=parseInt(h.substr(i*2,2),16);
        return {t:"str",v:o}; }
      let tok=""; while(p<S.length&&!WS(S.charCodeAt(p))&&DELIM.indexOf(S[p])<0){ tok+=S[p]; p++; }
      if(tok==="true"||tok==="false")return {t:"bool",v:tok==="true"};
      if(tok==="null")return {t:"null"};
      if(/^[+-]?(\d+\.?\d*|\.\d+)$/.test(tok)){
        const save=p; const m=/^\s+(\d+)\s+R(?![A-Za-z])/.exec(S.substr(p,24));
        if(/^\d+$/.test(tok)&&m){ p+=m[0].length; return {t:"ref",n:+tok,g:+m[1]}; }
        p=save; return {t:"num",v:parseFloat(tok)}; }
      throw new Error("unexpected '"+tok+"' at "+p);
    }
    const v=val(); return {v,end:p};
  }
  /* "N G obj" headers that are really there (not text inside a stream): an object's dictionary starts
     right after it. The LAST definition of a number wins, as in an incrementally updated file. */
  function findObjects(S){
    const re=/(\d+)\s+(\d+)\s+obj\b/g, at=new Map(); let m;
    while((m=re.exec(S))){ const pre=m.index?S.charCodeAt(m.index-1):10;
      if(!(m.index===0||WS(pre)||pre===62||pre===41||pre===93))continue;
      at.set(+m[1],{n:+m[1],g:+m[2],head:m.index,body:m.index+m[0].length}); }
    return at;
  }
  function getObj(S,objs,n){ const o=objs.get(n); if(!o)return null; try{ return parse(S,o.body).v; }catch(e){ return null; } }
  function deref(S,objs,v){ return (v&&v.t==="ref")?getObj(S,objs,v.n):v; }

  /* ---------------- the security handler ---------------- */
  async function fileKey(S,objs){
    let enc=null, id=null;
    const tr=[...S.matchAll(/\/Encrypt\s+(\d+)\s+(\d+)\s+R/g)].pop();
    if(tr)enc=getObj(S,objs,+tr[1]);
    else { const i=S.lastIndexOf("/Encrypt"); if(i>=0){ try{ enc=parse(S,i+8).v; }catch(e){} } }
    if(!enc||enc.t!=="dict")throw new Error("its encryption dictionary could not be read");
    /* v1.113 — the trailer's /ID ARRAY, not the first name that happens to start "/ID" (an /IDTree, say):
       the wrong one makes the key wrong and the file look password-protected */
    { const ms=[...S.matchAll(/\/ID\s*\[/g)];
      for(let q=ms.length-1;q>=0&&!id;q--){ try{ const a=parse(S,ms[q].index+3).v; if(a.t==="arr"&&a.v[0]&&a.v[0].t==="str")id=a.v[0].v; }catch(e){} } }
    const E=enc.v, num=k=>E[k]&&E[k].t==="num"?E[k].v:null, str=k=>E[k]&&E[k].t==="str"?E[k].v:null, nm=k=>E[k]&&E[k].t==="name"?E[k].v:null;
    if(nm("Filter")!=="Standard")throw new Error("it uses the "+(nm("Filter")||"unknown")+" security handler, which needs its own software");
    const V=num("V")||0, R=num("R")||2, P=num("P")|0, O=str("O"), U=str("U");
    const encMeta=!(E.EncryptMetadata&&E.EncryptMetadata.t==="bool"&&E.EncryptMetadata.v===false);
    let cfm="V2";
    if(V>=4){ const cf=deref(S,objs,E.CF), sf=nm("StmF")||"Identity";
      const f=cf&&cf.t==="dict"?deref(S,objs,cf.v[sf]):null; const m=f&&f.t==="dict"&&f.v.CFM&&f.v.CFM.v;
      cfm=(sf==="Identity")?"None":(m||"V2"); }
    if(V>=5){
      const pwd=new Uint8Array(0);
      const h=await hash2B(pwd,U.subarray(32,40),new Uint8Array(0),R);
      let ok=true; for(let i=0;i<32;i++)if(h[i]!==U[i]){ ok=false; break; }
      if(!ok)throw new Error("it needs a password to open");
      const ik=await hash2B(pwd,U.subarray(40,48),new Uint8Array(0),R);
      const key=cbcDec(ik,new Uint8Array(16),str("UE"),false);
      return {key,V,R,cfm:"AESV3",encMeta,ref:tr?+tr[1]:null};
    }
    const n=V===1?5:Math.max(5,Math.min(16,(num("Length")||40)/8|0));
    const pb=new Uint8Array(4); for(let i=0;i<4;i++)pb[i]=(P>>>(8*i))&255;
    let h=md5(cat(PAD,O.subarray(0,32),pb,id||new Uint8Array(0),(R>=4&&!encMeta)?new Uint8Array([255,255,255,255]):new Uint8Array(0)));
    if(R>=3)for(let i=0;i<50;i++)h=md5(h.subarray(0,n));
    const key=h.subarray(0,n);
    /* the empty user password must check out against /U, or the file needs a password to open */
    let ok;
    if(R===2){ const c=rc4(key,PAD); ok=c.every((b,i)=>b===U[i]); }
    else { let c=rc4(key,md5(cat(PAD,id||new Uint8Array(0))));
      for(let i=1;i<=19;i++){ const k2=key.map(b=>b^i); c=rc4(k2,c); }
      ok=c.every((b,i)=>b===U[i]); }
    if(!ok)throw new Error("it needs a password to open");
    return {key,V,R,cfm,encMeta,ref:tr?+tr[1]:null};
  }
  function objKey(K,n,g){
    if(K.cfm==="AESV3")return K.key;
    const ex=new Uint8Array([n&255,(n>>8)&255,(n>>16)&255,g&255,(g>>8)&255]);
    const h=md5(cat(K.key,ex,K.cfm==="AESV2"?fromLatin1("sAlT"):new Uint8Array(0)));
    return h.subarray(0,Math.min(K.key.length+5,16));
  }
  function decrypt(K,n,g,data){
    if(K.cfm==="None")return data;
    const k=objKey(K,n,g);
    if(K.cfm==="AESV2"||K.cfm==="AESV3"){ if(data.length<32)return data.length<16?new Uint8Array(0):cbcDec(k,data.subarray(0,16),data.subarray(16),true);
      return cbcDec(k,data.subarray(0,16),data.subarray(16),true); }
    return rc4(k,data);
  }

  /* ---------------- the file ---------------- */
  function isEncrypted(bytes){
    /* the trailer is at the end; a LINEARIZED file (most large drawing sets) also carries it at the very
       start, and an incrementally saved one can carry it anywhere — so: the head, the tail, then the
       whole of anything up to 64MB */
    const b=u8(bytes), RX=/\/Encrypt\s*(\d+\s+\d+\s+R|<<)/;
    if(RX.test(latin1(b.subarray(Math.max(0,b.length-1048576)))))return true;
    if(RX.test(latin1(b.subarray(0,Math.min(b.length,1048576)))))return true;
    if(b.length>2097152&&b.length<=67108864){ for(let o=1048576-64;o<b.length-1048576;o+=4194304-64){
        if(RX.test(latin1(b.subarray(o,Math.min(b.length,o+4194304)))))return true; } }
    return false;
  }
  async function inflate(data){
    if(typeof DecompressionStream==="undefined")return null;
    try{ const ds=new DecompressionStream("deflate"); const w=ds.writable.getWriter(); w.write(data); w.close();
      return new Uint8Array(await new Response(ds.readable).arrayBuffer()); }catch(e){ return null; }
  }
  async function unlock(bytes,log){
    const L=(...a)=>{ try{ log&&log(...a); }catch(e){} };
    const src=u8(bytes), S=latin1(src), objs=findObjects(S);
    const K=await fileKey(S,objs);
    L("encrypted PDF: standard handler V"+K.V+" R"+K.R+" "+K.cfm+" — unlocking with the empty user password");
    /* 1. object streams: decrypted in place in the raw bytes, so pdf-lib can read what is in them */
    const parts=[], compressed=new Set(); let last=0, nObjStm=0;
    const sorted=[...objs.values()].sort((a,b)=>a.head-b.head);
    for(const o of sorted){
      let d; try{ d=parse(S,o.body); }catch(e){ continue; }
      if(!d.v||d.v.t!=="dict"||!d.v.v.Type||d.v.v.Type.v!=="ObjStm")continue;
      let p=d.end; const sm=/^\s*stream(\r\n|\n|\r)/.exec(S.substr(p,16)); if(!sm)continue;
      const start=p+sm[0].length;
      let len=deref(S,objs,d.v.v.Length); len=len&&len.t==="num"?len.v:-1;
      if(!(len>=0&&S.substr(start+len,30).search(/^\s*endstream/)===0)){
        const e=S.indexOf("endstream",start); if(e<0)continue; len=e-start; while(len>0&&(S[start+len-1]==="\n"||S[start+len-1]==="\r"))len--; }
      const plain=decrypt(K,o.n,o.g,src.subarray(start,start+len));
      /* which objects live in it — the header, once inflated */
      const flt=d.v.v.Filter, isFlate=flt&&((flt.t==="name"&&flt.v==="FlateDecode")||(flt.t==="arr"&&flt.v.length===1&&flt.v[0].v==="FlateDecode"));
      const nObj=d.v.v.N&&d.v.v.N.t==="num"?d.v.v.N.v:0;
      if(isFlate){ const inf=await inflate(plain);
        if(inf){ const hs=latin1(inf.subarray(0,Math.min(inf.length,nObj*24+64))).trim().split(/\s+/); for(let i=0;i<nObj*2;i+=2)compressed.add(+hs[i]); } }
      const dictText=S.slice(o.body,d.end).replace(/\/Length\s+\d+(\s+\d+\s+R)?/,"/Length "+plain.length);
      parts.push(src.subarray(last,o.body), fromLatin1(dictText+"\nstream\n"), plain, fromLatin1("\nendstream"));
      const after=S.indexOf("endstream",start+len); last=after<0?start+len:after+9;
      nObjStm++;
    }
    parts.push(src.subarray(last));
    const stage=nObjStm?cat(...parts):src;
    /* 2. everything else through pdf-lib: strings and streams of the objects written at the top level */
    const {PDFDocument,PDFName,PDFDict,PDFArray,PDFString,PDFHexString,PDFRawStream,PDFStream}=PDFLib;
    const doc=await PDFDocument.load(stage,{ignoreEncryption:true,updateMetadata:false,throwOnInvalidObject:false});
    const ctx=doc.context, encRef=ctx.trailerInfo.Encrypt;
    const encNum=(encRef&&encRef.objectNumber!=null)?encRef.objectNumber:K.ref;
    const hex=b=>{ let s=""; for(let i=0;i<b.length;i++)s+=(b[i]<16?"0":"")+b[i].toString(16); return s; };
    let nStr=0, nStm=0;
    const walk=(v,n,g)=>{
      if(v instanceof PDFString||v instanceof PDFHexString){ nStr++; return PDFHexString.of(hex(decrypt(K,n,g,v.asBytes()))); }
      if(v instanceof PDFDict){ for(const [k,x] of v.entries()){ const y=walk(x,n,g); if(y!==x)v.set(k,y); } return v; }
      if(v instanceof PDFArray){ for(let i=0;i<v.size();i++){ const x=v.get(i), y=walk(x,n,g); if(y!==x)v.set(i,y); } return v; }
      return v;
    };
    for(const [ref,obj] of ctx.enumerateIndirectObjects()){
      const n=ref.objectNumber, g=ref.generationNumber;
      if(n===encNum||compressed.has(n))continue;
      if(obj instanceof PDFRawStream||obj instanceof PDFStream){
        const t=obj.dict.get(PDFName.of("Type")), tn=t&&t.asString?t.asString():"";
        if(tn==="/XRef")continue;
        walk(obj.dict,n,g);
        if(tn==="/Metadata"&&!K.encMeta)continue;
        if(obj instanceof PDFRawStream){ obj.contents=decrypt(K,n,g,obj.contents);
          if(obj.dict.has(PDFName.of("Length")))obj.dict.set(PDFName.of("Length"),ctx.obj(obj.contents.length)); nStm++; }
      } else walk(obj,n,g);
    }
    ctx.trailerInfo.Encrypt=undefined;
    const out=await doc.save({useObjectStreams:false,updateFieldAppearances:false});
    L("unlocked: "+nObjStm+" object stream(s), "+nStm+" stream(s) and "+nStr+" string(s) decrypted; "+doc.getPageCount()+" page(s)");
    return out;
  }
  return {isEncrypted,unlock,_t:{md5,rc4,cbcEnc,cbcDec,hash2B}};
})();
/* the file as opened: unlocked when it is encrypted, as it was otherwise. Never throws — on failure the
   original goes on, and the reason is kept for the export to say. */
async function miuUnlockPdf(buf,log){
  try{
    if(!MIU_DECRYPT.isEncrypted(buf)){ window._miuLockedWhy=null; return buf; }
    const out=await MIU_DECRYPT.unlock(buf,log);
    window._miuLockedWhy=null;
    return out.buffer.slice(out.byteOffset,out.byteOffset+out.byteLength);
  }catch(e){
    window._miuLockedWhy=(e&&e.message)||String(e);
    try{ log&&log("encrypted PDF could not be unlocked: "+window._miuLockedWhy); }catch(_){}
    return buf;
  }
}
/* v1.113 — AND A SAFETY NET UNDER EVERY pdf-lib LOAD. Ced: the export still failed "sometimes" with
   "Input document to `PDFDocument.load` is encrypted". Whatever let an encrypted file through to an
   export — a file opened by an older build and restored from the browser, a file the check above missed,
   a hand-over — the load itself now unlocks the bytes and tries again, in both tools, for every caller. */
(function miuGuardLoad(){
  try{
    if(typeof PDFLib==="undefined"||!PDFLib.PDFDocument){ miuGuardLoad.n=(miuGuardLoad.n||0)+1; if(miuGuardLoad.n<120)setTimeout(miuGuardLoad,500); return; }
    if(PDFLib.PDFDocument.load.__miu)return;
    const D=PDFLib.PDFDocument, load0=D.load.bind(D);
    /* v1.114 — bytes from another tab's window ("type NaN" from pdf-lib) are copied into this one's */
    const local=b=>{
      if(b==null||typeof b==="string"||b instanceof Uint8Array||b instanceof ArrayBuffer)return b;
      const tag=Object.prototype.toString.call(b);
      try{
        if(tag==="[object ArrayBuffer]")return new Uint8Array(b).slice();
        if(/Array\]$/.test(tag)&&b.buffer)return new Uint8Array(b.buffer,b.byteOffset||0,b.byteLength).slice();
      }catch(e){}
      return b;
    };
    const wrapped=async function(bytes,opts){
      bytes=local(bytes);
      try{ return await load0(bytes,opts); }
      catch(e){
        if((opts&&opts.ignoreEncryption)||!/encrypt/i.test(String(e&&e.message)))throw e;
        let raw=bytes; if(typeof raw==="string")throw e;
        raw=raw instanceof Uint8Array?raw:new Uint8Array(raw);
        let out;
        try{ out=await MIU_DECRYPT.unlock(raw,(...a)=>{ try{ if(typeof LOG==="function")LOG(...a); }catch(_){} }); }
        catch(e2){ try{ window._miuLockedWhy=(e2&&e2.message)||String(e2); }catch(_){} throw e; }
        try{ if(typeof S!=="undefined"&&S&&S.docBytes&&(S.docBytes===bytes||(S.docBytes.byteLength===raw.byteLength)))S.docBytes=out.buffer.slice(out.byteOffset,out.byteOffset+out.byteLength); }catch(_){}
        return load0(out,opts);
      }
    };
    wrapped.__miu=true; D.load=wrapped;
  }catch(e){}
})();

