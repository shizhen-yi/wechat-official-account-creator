// Check raster signatures and dimensions before using the browser decoder.
export function raster(bytes){
  const error=()=>{throw Error("只支持静态 PNG、JPEG 或 WebP，请转换图片格式再试。");};
  if(bytes.byteLength<26 || bytes.byteLength>8*1024*1024)error();
  const v=new DataView(bytes);
  const u8=n=>v.getUint8(n);
  const u16=n=>v.getUint16(n);
  const u32=n=>v.getUint32(n);
  const u24=n=>u8(n)+(u8(n+1)<<8)+(u8(n+2)<<16);
  let w=0,h=0,mime="";
  if(u32(0)===0x89504e47 && u32(4)===0x0d0a1a0a && u32(12)===0x49484452){
    mime="image/png";w=u32(16);h=u32(20);
    for(let p=8;p+12<=bytes.byteLength;p+=u32(p)+12){
      if(u32(p+4)===0x6163544c)error();
    }
  } else if(u16(0)===0xffd8){
    mime="image/jpeg";
    for(let i=2;i+9<bytes.byteLength;){
      if(u8(i++)!==255)error();
      while(i<bytes.byteLength && u8(i)===255)i++;
      const type=u8(i++),length=u16(i);
      if(length<2||length+i>bytes.byteLength)error();
      if([0xc0,0xc1,0xc2].includes(type)){h=u16(i+3);w=u16(i+5);break;}
      i+=length;
    }
  }else if(u32(0)===0x52494646&&u32(8)===0x57454250){
    mime="image/webp";
    if(u32(12)===0x56503858 && bytes.byteLength>=30){
      if(u8(20)&2)error();
      w=u24(24)+1;h=u24(27)+1;
    }else if(u32(12)===0x5650384c && u8(20)===47){
      const data=v.getUint32(21,true);w=(data&16383)+1;h=((data>>>14)&16383)+1;
    }else if(u32(12)===0x56503820 && bytes.byteLength>=30){
      w=v.getUint16(26,true)&16383;h=v.getUint16(28,true)&16383;
    }
  }
  if(!w||!h)error();
  if(w*h>24000000 || Math.max(w,h)>10000)throw Error("图片超过 2400 万像素或单边 10000 像素，请先缩小。");
  return {w,h,mime};
}

export async function sanitized(bytes){
  const {mime}=raster(bytes);
  let bitmap;
  try {
    bitmap=await createImageBitmap(new Blob([bytes],{type:mime}),{imageOrientation:"from-image"});
    const {width,height}=bitmap;
    if(width*height>24000000||Math.max(width,height)>10000)throw Error();
    const canvas=document.createElement("canvas");
    const scale=Math.min(1,1800/Math.max(width,height));
    canvas.width=Math.max(1,Math.round(width*scale));
    canvas.height=Math.max(1,Math.round(height*scale));
    const ctx=canvas.getContext("2d");
    ctx.fillStyle="#fff";
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    const src=canvas.toDataURL("image/jpeg",.88);
    if(!src.startsWith("data:image/jpeg;base64,")||src.length>4600000)throw Error();
    return src;
  }catch{throw Error("图片解码或转换失败，请换一张较小的静态图片。");}
  finally{bitmap?.close();}
}
