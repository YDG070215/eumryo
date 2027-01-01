# 글꼴 만들기: public/ 과 src/ 에 나오는 글자만 남긴다. 직접 적은 이름이 나오는 굵은 글꼴에는 한글 2,350자를 모두 둔다.
# pip install fonttools brotli / python3 fonts.py <IBMPlexSansKR-Regular.ttf> <IBMPlexSansKR-Bold.ttf> <BlackHanSans-Regular.ttf>
import glob, sys
from fontTools import subset
from fontTools.ttLib import TTFont
text = set(map(chr, range(32, 127)))
for f in glob.glob('public/**/*.html', recursive=True) + glob.glob('src/*.js') + glob.glob('public/data/*.json'):
    text |= set(open(f, encoding='utf8').read())
ks = {bytes([a, b]).decode('euc-kr') for a in range(0xB0, 0xC9) for b in range(0xA1, 0xFF)}
for src, out, name, chars in zip(sys.argv[1:], ('eumryo-sans-400', 'eumryo-sans-700', 'eumryo-can'), ('Eumryo Sans', 'Eumryo Sans', 'Eumryo Can'), (text, text | ks, text)):
    o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['kern', 'liga', 'tnum']; o.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    t = TTFont(src); s = subset.Subsetter(o); s.populate(text=''.join(chars)); s.subset(t)
    for n in t['name'].names:  # 원래 글꼴의 예약된 이름을 쓰지 않는다
        if n.nameID in (1, 3, 4): n.string = name
        if n.nameID == 6: n.string = name.replace(' ', '')
    t.flavor = 'woff2'; t.save(f'static/font/{out}.woff2')
