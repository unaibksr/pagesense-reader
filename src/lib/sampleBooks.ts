import type { BookChapter, BookMeta, TocItem } from '../types'
import { generateCoverDataUrl } from './textParser'

export const SAMPLE_BOOK_ID = 'sample-lantern-river-bank'

export function buildSampleBook(): {
  meta: BookMeta
  chapters: BookChapter[]
  toc: TocItem[]
} {
  const chapters: BookChapter[] = [
    {
      id: 'ch-0',
      title: 'Chapter 1: The Lantern on the Bank',
      html: `
        <h2>Chapter 1: The Lantern on the Bank</h2>
        <p>Every evening in early <strong>spring</strong>, Mara walked down to the muddy river <strong>bank</strong> to hang her warm brass <strong>lantern</strong> on an old oak tree. Its <strong>bark</strong> felt rough and cool beneath her fingers, while dry brown <strong>leaves</strong> softly <strong>rustled</strong> around her boots.</p>
        <p>She was not trying to impress anyone. She simply liked to <strong>watch</strong> the little paper boats <strong>drift</strong> past in the quiet <strong>twilight</strong>. Whenever a strong <strong>current</strong> pulled a boat too close to the <strong>reeds</strong>, the steady amber <strong>light</strong> helped the fishermen steer safely back toward the calm <strong>harbor</strong>.</p>
        <p>Earlier that afternoon, Mara had visited the village <strong>bank</strong> to pay her rent and withdraw a few coins for lamp oil. The clerk had been very <strong>kind</strong> and <strong>patient</strong>, tying her small parcel of wicks with twine and a neat <strong>bow</strong>.</p>
        <blockquote><p>“It is a <strong>fair</strong> price for peace of mind,” the clerk had said with a smile. “Not every night brings <strong>fair</strong> weather.”</p></blockquote>
        <p>Now, as a cool <strong>wind</strong> blew across the wide green <strong>plain</strong>, a distant dog began to <strong>bark</strong> behind the wooden gate. Mara checked her grandfather’s silver pocket <strong>watch</strong>, felt the tiny weight of the <strong>light</strong> cloth bag over her shoulder, and listened to the river <strong>murmur</strong> over smooth stones.</p>
      `,
      plainText:
        'Chapter 1: The Lantern on the Bank. Every evening in early spring, Mara walked down to the muddy river bank to hang her warm brass lantern on an old oak tree. Its bark felt rough and cool beneath her fingers, while dry brown leaves softly rustled around her boots. She liked to watch the little paper boats drift past in the quiet twilight. Whenever a strong current pulled a boat too close to the reeds, the steady amber light helped the fishermen steer safely back toward the calm harbor. Earlier that afternoon, Mara had visited the village bank to pay her rent and withdraw a few coins for lamp oil. The clerk had been very kind and patient, tying her small parcel of wicks with twine and a neat bow. As a cool wind blew across the wide green plain, a distant dog began to bark behind the wooden gate. Mara checked her pocket watch and listened to the river murmur over smooth stones.',
    },
    {
      id: 'ch-1',
      title: 'Chapter 2: The Letter with the Red Seal',
      html: `
        <h2>Chapter 2: The Letter with the Red Seal</h2>
        <p>Before the last ferry <strong>leaves</strong> the dock, a young boy stepped onto the wooden <strong>threshold</strong> of Mara’s cottage. A cold <strong>draft</strong> swept in under the door as he handed her a folded <strong>note</strong> closed with a <strong>fragile</strong> red wax <strong>seal</strong>.</p>
        <p>Mara did not want to <strong>tear</strong> the thin paper, so she carefully slid her fingernail beneath the mark. Inside, the blue ink had slightly <strong>faded</strong>, yet she could still read every <strong>plain</strong> word: <em>“Meet me beside the old stone <strong>well</strong> when the moon rises. Come alone, and bring your father’s brass key.”</em></p>
        <p>A single <strong>tear</strong> rolled down her cheek. She had kept that key hidden for seven winters, afraid to <strong>seal</strong> the memory away or open it again. Softly, she took a deep breath to <strong>steady</strong> herself. From the kitchen came a gentle <strong>fine</strong> mist of steam rising off her cooling tea.</p>
        <p>For a long moment she watched the orange <strong>embers</strong> glow inside the stone <strong>hearth</strong>. She had no wish to <strong>harbor</strong> old doubts, so she slipped the brass key into her coat, blew out the small candle, and stepped outside where a single white <strong>crane</strong> stood silently in the shallow water.</p>
      `,
      plainText:
        'Chapter 2: The Letter with the Red Seal. Before the last ferry leaves the dock, a young boy stepped onto the wooden threshold of Mara’s cottage. A cold draft swept in under the door as he handed her a folded note closed with a fragile red wax seal. Mara did not want to tear the thin paper. Inside, the blue ink had faded, yet she could still read every plain word. A single tear rolled down her cheek. She watched the orange embers glow inside the stone hearth. She had no wish to harbor old doubts, so she stepped outside where a single white crane stood silently in the shallow water.',
    },
    {
      id: 'ch-2',
      title: 'Chapter 3: The Winding Path',
      html: `
        <h2>Chapter 3: The Winding Path</h2>
        <p>The narrow trail began to <strong>wind</strong> slowly up the dark hillside, curving past a cold mountain <strong>spring</strong> that bubbled out from mossy rocks. Above the trees, a single dark <strong>bat</strong> circled quietly against the <strong>pitch</strong> dark sky.</p>
        <p>Mara paused to catch her breath and <strong>draw</strong> a cup of icy water from the stone <strong>well</strong>. The brass lantern <strong>cast</strong> long trembling shadows across the grass, where moonlight <strong>shimmered</strong> softly on the wet clover. Far below, the river looked like a thin silver ribbon sleeping through the <strong>rest</strong> of the night.</p>
        <p>When a soft musical <strong>note</strong> floated up from the valley, Mara stopped and let her eyes adjust. She caught a brief <strong>glimpse</strong> of a dark boat resting at the far edge of the water. Its wooden <strong>bow</strong> pointed straight toward the stone stairs.</p>
        <p>“You came,” a gentle voice <strong>whispered</strong> as a tall figure <strong>rose</strong> slowly from a fallen log. In his hand rested a single white <strong>rose</strong>, bright and quiet against his dark coat. “I know you have had much to <strong>bear</strong> since the storm.”</p>
      `,
      plainText:
        'Chapter 3: The Winding Path. The narrow trail began to wind slowly up the dark hillside, curving past a cold mountain spring that bubbled out from mossy rocks. Above the trees, a single dark bat circled quietly against the pitch dark sky. Mara paused to draw a cup of icy water from the stone well. The brass lantern cast long trembling shadows across the grass, where moonlight shimmered softly. She caught a brief glimpse of a dark boat whose wooden bow pointed toward the stone stairs. A gentle voice whispered as a tall figure rose slowly from a fallen log, holding a single white rose.',
    },
    {
      id: 'ch-3',
      title: 'Chapter 4: Home Before Dawn',
      html: `
        <h2>Chapter 4: Home Before Dawn</h2>
        <p>They sat together on the flat stone steps until the first soft glow of morning touched the clouds. He showed her a rough first <strong>draft</strong> of the harbor map her father had started years ago — a clear <strong>kind</strong> of promise written in neat ink so no boat would lose its way again.</p>
        <p>When they finally began to <strong>draw</strong> the old iron cover back across the hollow box, the heavy lid felt light in their shared hands. There was no need for loud speeches or grand vows. Everything felt <strong>fine</strong>, simple, and deeply calm.</p>
        <p>At the bottom of the lane, the village <strong>fair</strong> was already waking up. Bakers opened warm shutters, wooden stalls glowed with hanging paper <strong>lanterns</strong>, and a sleepy gray <strong>seal</strong> slipped silently from the sunny rock into the green bay.</p>
        <p>Mara looked down at the quiet river one last time. She had learned something wonderfully simple during that long night: every word, just like every person, shows its true meaning only when you listen closely to the story around it. Now she was ready to go home, rest well, and begin the next chapter.</p>
      `,
      plainText:
        'Chapter 4: Home Before Dawn. They sat together on the flat stone steps until the first soft glow of morning touched the clouds. He showed her a rough first draft of the harbor map her father had started years ago. At the bottom of the lane, the village fair was already waking up with hanging paper lanterns and a sleepy gray seal. Mara looked down at the quiet river one last time. Every word, just like every person, shows its true meaning only when you listen closely to the story around it.',
    },
  ]

  const toc: TocItem[] = chapters.map((ch, idx) => ({
    id: `toc-${idx}`,
    label: ch.title,
    chapterIndex: idx,
  }))

  const coverUrl = generateCoverDataUrl(
    'The Lantern on the Bank',
    'PageSense Sample Story',
    '#2d5a4c',
    '#163029',
  )

  return {
    meta: {
      id: SAMPLE_BOOK_ID,
      title: 'The Lantern on the Bank',
      author: 'PageSense Sample Story',
      format: 'epub',
      coverUrl,
      addedAt: Date.now() - 1000,
      lastOpenedAt: Date.now() - 1000,
      totalUnits: chapters.length,
      progressUnit: 0,
      progressRatio: 0,
      scrollPercent: 0,
      isSample: true,
      language: 'en',
      description:
        'A cozy 4-chapter story packed with multi-meaning words (bank, bark, light, spring, wind, seal, tear, watch, fair, rose, bow) so you can try context-aware A1–B2 tap definitions right away.',
    },
    chapters,
    toc,
  }
}
