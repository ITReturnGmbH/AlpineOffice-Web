import struct
from pathlib import Path
root=Path(__file__).parent
out=root/'icons';out.mkdir(exist_ok=True)
for kind in ['writer','calc','slides','notes','pdf','draw']:
 p=root/'dist'/'assets'/f'file-{kind}.png'
 data=p.read_bytes()
 w,h=struct.unpack('>II',data[16:24])
 assert 1<=w<=256 and 1<=h<=256
 (out/f'file-{kind}.ico').write_bytes(struct.pack('<HHHBBBBHHII',0,1,1,w%256,h%256,0,0,1,32,len(data),22)+data)
