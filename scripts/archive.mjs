// ZIP32, stored entries, UTF-8 names, fixed 2026-01-01 timestamp, no file paths from the host.
const word = n => { const b=Buffer.alloc(2); b.writeUInt16LE(n); return b; };
const dword = n => { const b=Buffer.alloc(4); b.writeUInt32LE(n>>>0); return b; };
function crc32(bytes) {
  let value=0xffffffff;
  for (const b of bytes) {
    value^=b;
    for (let i=0;i<8;i++) value=(value>>>1)^((value&1)?0xedb88320:0);
  }
  return (value^0xffffffff)>>>0;
}

export function zip(entries) {
  const local=[], central=[];
  let offset=0;
  const names=new Set();
  for (const [file,bytes] of entries) {
    if (!/^[a-z0-9./\u4e00-\u9fff-]+$/i.test(file) ||
        file.split("/").some(s=>s.startsWith(".")||!s) || names.has(file) ||
        !Buffer.isBuffer(bytes) || bytes.length>2_000_000) throw Error("invalid entry");
    names.add(file);
    const name=Buffer.from(file);
    const shared=Buffer.concat([
      word(20),word(0x800),word(0),word(0),word((46<<9)+33),
      dword(crc32(bytes)),dword(bytes.length),dword(bytes.length),word(name.length),word(0)
    ]);
    const head=Buffer.concat([dword(0x04034b50),shared,name]);
    local.push(head,bytes);
    central.push(Buffer.concat([dword(0x02014b50),word(20),shared,word(0),word(0),word(0),dword(0),dword(offset),name]));
    offset+=head.length+bytes.length;
  }
  const dir=Buffer.concat(central);
  const end=Buffer.concat([dword(0x06054b50),word(0),word(0),word(central.length),word(central.length),
    dword(dir.length),dword(offset),word(0)]);
  return Buffer.concat([...local,dir,end]);
}
