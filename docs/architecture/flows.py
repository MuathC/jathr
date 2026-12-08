"""Draw the architecture flowcharts as HTML pages with inline SVG.

Run: python3 flows.py && sh render.sh
"""
from html import escape

W, H = 1920, 1080
INK, MUTED, FAINT, LINE = '#101111', '#595959', '#8a8a8a', '#c9c9c9'
BAD, OK, WARN = '#c2382b', '#1d7a49', '#8a5d0c'
FILL = {
    'plain': ('#ffffff', INK, INK, MUTED),
    'soft': ('#f3f3f2', LINE, INK, MUTED),
    'ink': (INK, INK, '#ffffff', 'rgba(255,255,255,.7)'),
    'bad': ('#fbeceb', BAD, BAD, MUTED),
    'ok': ('#eaf3ee', OK, OK, MUTED),
    'warn': ('#f7f1e6', WARN, WARN, MUTED),
}


class Fig:
    def __init__(self, eyebrow, title):
        self.parts = []
        self.eyebrow, self.title = eyebrow, title

    def box(self, x, y, w, h, title, sub=None, kind='plain', size=24, r=18, top=False):
        bg, stroke, tc, sc = FILL[kind]
        self.parts.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{bg}" stroke="{stroke}" stroke-width="2.5"/>')
        sub_html = f'<div class="s" style="color:{sc}">{sub}</div>' if sub else ''
        self.parts.append(
            f'<foreignObject x="{x}" y="{y}" width="{w}" height="{h}"><div class="c"{' style="justify-content:flex-start;padding-top:22px"' if top else ''}>'
            f'<div class="t" style="color:{tc};font-size:{size}px">{title}</div>{sub_html}</div></foreignObject>')

    def group(self, x, y, w, h, label):
        self.parts.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="26" fill="none" stroke="{INK}" stroke-width="2" stroke-dasharray="10 8"/>')
        self.parts.append(f'<rect x="{x + 24}" y="{y - 16}" width="{len(label) * 13 + 28}" height="32" rx="16" fill="{INK}"/>')
        self.parts.append(f'<text x="{x + 38}" y="{y + 6}" class="g">{escape(label)}</text>')

    def diamond(self, cx, cy, w, h, text):
        pts = f'{cx},{cy - h / 2} {cx + w / 2},{cy} {cx},{cy + h / 2} {cx - w / 2},{cy}'
        self.parts.append(f'<polygon points="{pts}" fill="#fff" stroke="{INK}" stroke-width="2.5" stroke-linejoin="round"/>')
        self.parts.append(f'<foreignObject x="{cx - w / 2 + 30}" y="{cy - h / 2}" width="{w - 60}" height="{h}"><div class="c"><div class="t" style="font-size:20px">{text}</div></div></foreignObject>')

    def pill(self, x, y, w, text, kind='ink'):
        bg, stroke, tc, _ = FILL[kind]
        self.parts.append(f'<rect x="{x}" y="{y}" width="{w}" height="52" rx="26" fill="{bg}" stroke="{stroke}" stroke-width="2.5"/>')
        self.parts.append(f'<foreignObject x="{x}" y="{y}" width="{w}" height="52"><div class="c"><div class="t" style="color:{tc};font-size:19px">{text}</div></div></foreignObject>')

    def arrow(self, pts, label=None, at=None, dashed=False, color=INK, anchor='middle'):
        d = 'M' + ' L'.join(f'{x},{y}' for x, y in pts)
        dash = ' stroke-dasharray="8 7"' if dashed else ''
        mk = 'url(#ah)' if color == INK else 'url(#ahm)'
        self.parts.append(f'<path d="{d}" fill="none" stroke="{color}" stroke-width="2.5"{dash} stroke-linejoin="round" marker-end="{mk}"/>')
        if label:
            lx, ly = at or pts[0]
            self.parts.append(f'<text x="{lx}" y="{ly}" class="l" text-anchor="{anchor}">{escape(label)}</text>')

    def note(self, x, y, w, h, text):
        self.parts.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="14" fill="#fffdf4" stroke="{LINE}" stroke-width="1.5" stroke-dasharray="5 5"/>')
        self.parts.append(f'<foreignObject x="{x}" y="{y}" width="{w}" height="{h}"><div class="c n">{text}</div></foreignObject>')

    def text(self, x, y, s, cls='l', anchor='start'):
        self.parts.append(f'<text x="{x}" y="{y}" class="{cls}" text-anchor="{anchor}">{escape(s)}</text>')

    def save(self, name):
        head = f'''<!doctype html><html><head><meta charset="utf-8"><style>
@font-face {{ font-family: 'Kindi Sans'; src: url('../../public/fonts/kindi-sans-400.woff2'); font-weight: 400; }}
@font-face {{ font-family: 'Kindi Sans'; src: url('../../public/fonts/kindi-sans-700.woff2'); font-weight: 500 800; }}
@font-face {{ font-family: 'Kindi Mono'; src: url('../../public/fonts/kindi-mono-400.woff2'); }}
@font-face {{ font-family: 'Alexandria'; src: url('../../public/fonts/alexandria-a.woff2'); unicode-range: U+600-6FF; }}
* {{ margin: 0; }} body {{ width: {W}px; height: {H}px; background: #fff; font-family: 'Kindi Sans', 'Alexandria', sans-serif; -webkit-font-smoothing: antialiased; }}
.c {{ width: 100%; height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 10px 16px; box-sizing: border-box; }}
.t {{ font-weight: 700; letter-spacing: -0.015em; line-height: 1.2; color: {INK}; }}
.s {{ font-size: 17px; line-height: 1.35; margin-top: 6px; }}
.n {{ font-size: 16.5px; line-height: 1.45; color: {MUTED}; text-align: left; align-items: flex-start; padding: 12px 18px; }}
.n b {{ color: {INK}; }}
.l {{ font-family: 'Kindi Mono', monospace; font-size: 17px; fill: {MUTED}; }}
.g {{ font-family: 'Kindi Mono', monospace; font-size: 16px; fill: #fff; font-weight: 700; }}
.eb {{ font-family: 'Kindi Mono', monospace; font-size: 20px; fill: {MUTED}; }}
.ti {{ font-size: 44px; font-weight: 800; fill: {INK}; letter-spacing: -0.03em; }}
.chip {{ display: inline-block; }}
</style></head><body><svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">
<defs>
<marker id="ah" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="12" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto"><path d="M1,1 L11,6 L1,11" fill="none" stroke="{INK}" stroke-width="2.2" stroke-linejoin="round"/></marker>
<marker id="ahm" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="12" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto"><path d="M1,1 L11,6 L1,11" fill="none" stroke="{FAINT}" stroke-width="2.2" stroke-linejoin="round"/></marker>
</defs>
<text x="80" y="78" class="eb">{escape(self.eyebrow)}</text>
<text x="80" y="132" class="ti">{escape(self.title)}</text>
<image href="../../public/brand/logo.svg" x="1690" y="44" width="150" height="78"/>
'''
        open(f'{name}.html', 'w').write(head + '\n'.join(self.parts) + '\n</svg></body></html>\n')


# ---------------------------------------------------------------- whole system
f = Fig('The whole system', 'From a dropped line to the right team, explained once')
f.pill(80, 334, 190, 'Line goes down', 'bad')
f.arrow([(270, 360), (338, 360)])
f.box(340, 270, 330, 180, '1 · Network watch', 'Notices the drop on its own and tries the remote fixes')
f.arrow([(670, 360), (758, 360)])
f.diamond(870, 360, 220, 160, 'Fixed remotely?')
f.arrow([(870, 440), (870, 538)], 'yes', (890, 495), anchor='start')
f.box(760, 540, 220, 110, 'Closed quietly', 'The customer never had to call', 'ok', 21)
f.arrow([(980, 360), (1068, 360)], 'no', (1024, 346))
f.box(1070, 270, 330, 180, '2 · Conversation', 'WhatsApp, then one short call in Saudi Arabic', 'ink')
f.arrow([(1400, 360), (1488, 360)])
f.box(1490, 270, 350, 180, '3 · Jev decision', 'Picks the owning team, the urgency and whether a technician visits')
f.box(1135, 540, 200, 90, 'Customer', None, 'soft', 21)
f.arrow([(1235, 538), (1235, 452)])
f.arrow([(1255, 452), (1255, 538)])
f.text(1272, 500, 'talks once')
f.arrow([(1665, 450), (1665, 538)])
f.box(1540, 540, 250, 90, 'Ticket to the right team', None, 'plain', 20)
f.arrow([(1665, 630), (1665, 688)])
f.box(1540, 690, 250, 90, 'Update + tracking link', None, 'plain', 20)
# shared case record
f.parts.append(f'<rect x="80" y="860" width="1760" height="150" rx="22" fill="#f3f3f2" stroke="{LINE}" stroke-width="2"/>')
f.text(110, 900, 'ONE SHARED CASE RECORD · every layer adds to it, nobody asks twice', 'l')
fields = [('Customer · line', 1), ('What the network saw', 1), ('Already tried', 1), ('Diagnosis', 1),
          ('Complaint', 2), ('Symptoms', 2), ('Visit time', 2), ('Owner · urgency', 3)]
x = 110
for name, layer in fields:
    w = 196
    kind = {1: 'ink', 2: 'plain', 3: 'ok'}[layer]
    f.box(x, 920, w, 70, name, f'layer {layer}', kind, 16, 12)
    x += w + 13
for sx in (505, 1235, 1585):
    pass
f.arrow([(400, 452), (400, 858)], dashed=True, color=FAINT)
f.arrow([(1110, 452), (1110, 858)], dashed=True, color=FAINT)
f.arrow([(1515, 452), (1515, 858)], dashed=True, color=FAINT)
f.text(412, 700, 'writes')
f.text(1122, 700, 'writes')
f.text(1500, 700, 'writes', anchor='end')
f.save('system')

# ---------------------------------------------------------------- layer 1
f = Fig('Layer 1 · Network watch', 'Notice it before the customer does')
f.box(80, 300, 270, 150, 'Every line, all the time', 'traffic, connection, fibre box alarms', 'soft', 22)
f.arrow([(350, 375), (418, 375)])
f.box(420, 300, 290, 150, "Compare with this line's usual evening", None, 'plain', 22)
f.arrow([(710, 375), (778, 375)])
f.diamond(890, 375, 220, 170, 'Sudden drop?')
f.arrow([(890, 460), (890, 530), (565, 530), (565, 452)], 'no · keep watching', (728, 560))
f.arrow([(1000, 375), (1068, 375)], 'yes', (1034, 361))
f.diamond(1190, 375, 240, 180, 'Neighbours down too?')
f.arrow([(1190, 285), (1190, 252)], 'yes', (1206, 275), anchor='start')
f.box(1040, 172, 300, 78, 'Area outage', 'one incident, not 300 calls', 'warn', 20)
f.arrow([(1310, 375), (1388, 375)], 'no', (1349, 361))
# remote-fix agent
f.group(1390, 270, 450, 330, 'REMOTE-FIX AGENT')
f.box(1430, 300, 370, 70, 'Read the line', 'light level, alarms, account', 'plain', 20)
f.arrow([(1615, 370), (1615, 398)])
f.box(1430, 400, 370, 70, 'Reset the connection', None, 'plain', 20)
f.arrow([(1615, 470), (1615, 498)])
f.box(1430, 500, 370, 70, 'Reboot the fibre box', None, 'plain', 20)
f.arrow([(1615, 600), (1615, 693)])
f.diamond(1615, 780, 240, 170, 'Internet back?')
f.arrow([(1495, 780), (1302, 780)], 'yes', (1400, 766))
f.box(1060, 730, 240, 100, 'Closed quietly', 'logged, no call needed', 'ok', 21)
f.arrow([(1615, 865), (1615, 908)], 'no', (1631, 893), anchor='start')
f.box(1420, 910, 390, 100, 'Open a case', 'what it tried + diagnosis: no light at the box', 'bad', 21)
f.arrow([(1420, 960), (1032, 960)])
f.box(730, 910, 300, 100, 'Message the customer', 'on WhatsApp, before they call us', 'plain', 21)
f.arrow([(730, 960), (552, 960)])
f.pill(330, 934, 220, 'to Layer 2 →')
f.note(80, 630, 560, 130, '<div><b>Cheap first, smart second.</b> Simple rules watch every line. The agent only wakes up for the few lines that look wrong, and it can only use a short list of safe actions.</div>')
f.save('layer-1')

# ---------------------------------------------------------------- layer 2
f = Fig('Layer 2 · Conversation', 'Talk like it already knows')
f.box(80, 200, 290, 120, 'Case record', 'from Layer 1 + the WhatsApp message', 'soft', 22)
f.arrow([(225, 320), (225, 378)])
f.box(80, 380, 290, 120, 'Brief the agent', "what we know, what's missing, what not to ask", 'plain', 22)
f.arrow([(225, 500), (225, 558)])
f.box(80, 560, 290, 120, 'Call and confirm', '"we saw your line drop at 9:02 and tried a restart"', 'plain', 22)
f.arrow([(370, 620), (460, 620), (460, 365), (518, 365)])
# the loop
f.group(500, 250, 1060, 540, 'ONE TURN · ABOUT 2.5 SECONDS')
f.box(540, 300, 250, 130, 'Customer speaks', 'or types, or cuts in', 'soft', 22)
f.arrow([(790, 365), (878, 365)])
f.box(880, 300, 250, 130, 'Speech to text', 'Saudi Arabic', 'plain', 22)
f.arrow([(1130, 365), (1218, 365)])
f.box(1220, 300, 290, 130, 'Agent', 'writes the reply and updates the case together', 'ink', 24)
f.arrow([(1365, 430), (1365, 498)])
f.box(1220, 500, 290, 120, 'Speaks back', 'sentence by sentence, natural voice', 'plain', 22)
f.arrow([(1220, 560), (1112, 560)])
f.diamond(1000, 560, 220, 170, 'Anything missing?')
f.arrow([(890, 560), (665, 560), (665, 432)], 'yes · next question', (780, 590))
f.arrow([(1000, 645), (1000, 838)], 'no', (1016, 750), anchor='start')
f.box(840, 840, 320, 110, 'Book the visit, say goodbye', '"بتوصلك رسالة واتساب"', 'plain', 21)
f.arrow([(1160, 895), (1268, 895)])
f.pill(1270, 869, 270, 'Finished case → Layer 3', 'ok')
f.note(1600, 300, 260, 200, '<div><b>House rules</b><br>Najdi dialect<br>One question at a time<br>Never re-ask what we know<br>No promised times</div>')
f.arrow([(1598, 365), (1512, 365)], dashed=True, color=FAINT)
f.note(1600, 540, 260, 250, '<div><b>Why it feels instant</b><br>Starts thinking 0.2 s after you pause<br>A short "اها، تمام" fills the gap<br>First sentence plays while the rest is written</div>')
f.arrow([(1598, 600), (1512, 580)], dashed=True, color=FAINT)
f.save('layer-2')

# ---------------------------------------------------------------- layer 3
f = Fig('Layer 3 · Jev decision', 'Send it to the team that can fix it')
f.box(80, 230, 270, 110, 'Finished case', 'all 8 fields', 'soft', 22)
f.box(80, 400, 270, 110, 'Line history', 'past faults and visits', 'soft', 22)
f.box(80, 570, 270, 110, 'Team list', 'who owns what, at Waseet and Sahab', 'soft', 22)
for y in (285, 455, 625):
    f.arrow([(350, y), (418, y)])
f.group(420, 200, 840, 580, 'JEV DECISION MODEL')
f.box(460, 240, 760, 110, 'Read the facts', 'where is the fault (house, line, network) · how bad · has it happened before', 'ink', 24)
for cx in (590, 840, 1090):
    f.arrow([(cx, 350), (cx, 408)])
f.box(460, 410, 260, 220, 'Who owns it?', None, 'plain', 22, top=True)
bars = [('Sahab Field', .86), ('Sahab Network', .09), ('Waseet Care', .04)]
for i, (n, p) in enumerate(bars):
    y = 488 + i * 44
    f.text(480, y + 4, n, 'l')
    f.parts.append(f'<rect x="480" y="{y + 14}" width="220" height="8" rx="4" fill="#f3f3f2"/>')
    f.parts.append(f'<rect x="480" y="{y + 14}" width="{220 * p:.0f}" height="8" rx="4" fill="{INK if i == 0 else LINE}"/>')
    f.text(700, y + 4, f'{p:.0%}', 'l', 'end')
f.box(740, 410, 200, 220, 'How urgent?', '1 to 5<br><b style="color:#101111;font-size:34px">4</b><br>one home fully offline', 'plain', 22)
f.box(960, 410, 260, 220, 'Visit needed?', 'is the fault outside the house?<br><b style="color:#101111;font-size:34px">Yes</b>', 'plain', 22)
for cx in (590, 1090):
    f.parts.append(f'<path d="M{cx},630 L{cx},690" fill="none" stroke="{INK}" stroke-width="2.5"/>')
f.parts.append(f'<path d="M590,690 L1090,690" fill="none" stroke="{INK}" stroke-width="2.5"/>')
f.arrow([(840, 630), (840, 690), (1290, 690), (1290, 375), (1298, 375)], 'one answer', (1150, 718))
f.diamond(1400, 375, 200, 150, 'Sure enough?')
f.arrow([(1400, 300), (1400, 250)], 'no', (1416, 282), anchor='start')
f.box(1300, 152, 200, 96, 'A person decides', 'sees Jev’s best guesses', 'warn', 19)
f.arrow([(1500, 375), (1548, 375)], 'yes', (1524, 361))
f.box(1550, 310, 290, 130, 'Ticket to that team', 'with the whole case, not a summary', 'ok', 22)
f.arrow([(1695, 440), (1695, 518)])
f.box(1550, 520, 290, 110, 'Customer gets an update', 'who has it, when, tracking link', 'plain', 21)
f.arrow([(1695, 630), (1695, 708)])
f.box(1550, 710, 290, 110, 'Technician closes it', None, 'plain', 21)
f.arrow([(1695, 820), (1695, 880), (840, 880), (840, 782)], 'the result teaches Jev who really owned it', (1260, 912), dashed=True, color=FAINT)
f.save('layer-3')
