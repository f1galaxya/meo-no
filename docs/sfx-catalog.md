# Danh mục 152 SFX — Mèo Nổ Giang Hồ (Stable Audio 3 Medium)

Tài liệu quy chuẩn toàn bộ **152 hiệu ứng âm thanh** (36 SFX hệ thống/3D/UI + 116 SFX kỹ năng từng lá bài), đồng bộ 1-1 với [`sfx-prompts.json`](./sfx-prompts.json).

## 1. Thiết lập chuẩn trên Gradio UI (Stable Audio 3 `medium` · 44.1 kHz Stereo)

- **Prompt:** Copy nguyên văn chuỗi bắt đầu bằng `TrackType: SFX, ...` (đã chặn nhạc nền/giọng nói ở cuối prompt).
- **Steps:** Giữ cố định **`8`** theo mặc định tối ưu của Stable Audio 3 Medium.
- **Thời lượng (giây):** Điền đúng số giây ở cột `Ưu tiên / Giây` (`1s–4s`).
- **Số phiên bản (Take):** Chọn **`2`** hoặc **`3`**, **Seed = `-1`** để lấy take có transient sạch và đúng chất nhất.
- **Hậu kỳ tự động:** Luôn tick **`Tự cắt khoảng lặng đầu/đuôi`** và **`Chuẩn hóa âm lượng (-1 dB)`**.

### Batch gợi ý trên Google Colab (chạy qua Gradio Client từ `sfx-prompts.json`)

```python
import json, shutil, pathlib
from gradio_client import Client

client = Client("YOUR_GRADIO_URL")  # hoặc gọi trực tiếp hàm generate của notebook
data = json.load(open("sfx-prompts.json", encoding="utf-8"))
out_dir = pathlib.Path("sfx_out"); out_dir.mkdir(exist_ok=True)

for item in data["items"]:
    if item["priority"] != "P0":  # đổi filter thành P1/P2 hoặc bỏ if để render hết 152 file
        continue
    res = client.predict(item["prompt"], item["durationSec"], item["steps"], 2, -1, True, True)
    shutil.copy(res[0], out_dir / f"{item['id']}.wav")
```

## 2. Thống kê tổng quan

| Phần | Tổng số | P0 (Bắt buộc) | P1 (Quan trọng) | P2 (Mở rộng) |
|---|---:|---:|---:|---:|
| Phần A — Hệ thống, Bàn đấu & 3D | 36 | 36 | 0 | 0 |
| Phần B — 116 Lá bài (14 bộ) | 116 | 23 | 53 | 40 |
| **Tổng cộng** | **152** | **59** | **53** | **40** |

---

## Phần A — 36 SFX Hệ thống, Ván đấu & Đấu trường 3D

### A1. Thao tác lá bài (10 SFX)

| Mã file | Tên SFX | Ưu tiên / Giây | Mục tiêu đầu ra | Prompt (Stable Audio 3) |
|---|---|---:|---|---|
| `sys_draw_card` | Rút lá từ đỉnh chồng bài | P0 · 1s | Tiếng giấy bài dày trượt nhanh tách khỏi xấp bài kèm luồng gió nhẹ rõ nét. | `TrackType: SFX, single crisp playing card sliding quickly off a deck, subtle paper friction snap and soft air flick, clean dry studio foley, no music, no vocals` |
| `sys_draw_bottom` | Rút lá từ đáy chồng bài | P0 · 2s | Tiếng bài rút lòn từ dưới đáy đầm ấm và trượt dứt khoát hơn rút đỉnh. | `TrackType: SFX, heavy playing card pulled from underneath a thick stacked deck, low wooden table scrape and crisp paper snap, clean dry studio foley, no music, no vocals` |
| `sys_play_card` | Đánh bài ra bàn | P0 · 1s | Tiếng vẩy cổ tay quăng bài đập gọn lên mặt bàn gỗ võ lâm dứt khoát. | `TrackType: SFX, crisp card snap slapped cleanly onto a solid lacquered wood table, tight transient punch, clean dry studio foley, no music, no vocals` |
| `sys_card_select` | Chọn / hover lá trên tay | P0 · 1s | Tiếng sột soạt cực ngắn và thanh khi lướt ngón tay chọn lá trên tay. | `TrackType: SFX, ultra short subtle fingertip tap on stiff cardstock edge, soft dry click, close mic studio foley, no music, no vocals` |
| `sys_card_flip` | Lật ngửa lá bài | P0 · 1s | Tiếng vung bài xoay lật mặt giấy giòn tan ở cự ly gần. | `TrackType: SFX, single playing card flipping briskly mid-air and landing flat on wood, crisp paper flutter, clean dry studio foley, no music, no vocals` |
| `sys_shuffle` | Xáo trộn chồng bài | P0 · 2s | Tiếng xòe bài riffle shuffle đều nhịp rồi gộp xấp gọn gàng. | `TrackType: SFX, fast crisp riffle card shuffle followed by neat square deck tap on wood table, close mic clean dry studio foley, no music, no vocals` |
| `sys_deal_cards` | Chia bài đầu ván | P0 · 2s | Chuỗi 4-5 tiếng vẩy bài liên hoàn nhanh nhịp chia bài cho cả bàn. | `TrackType: SFX, rapid rhythmic sequence of five playing cards flicked and dealt across a wooden table, crisp paper slides, clean dry studio foley, no music, no vocals` |
| `sys_discard` | Bỏ bài vào chồng bỏ | P0 · 1s | Tiếng thả bài trôi nhẹ xuống đống bài bỏ âm trầm êm dịu. | `TrackType: SFX, soft muted playing card tossed onto a loose paper discard pile, light brush slide, clean dry studio foley, no music, no vocals` |
| `sys_place_bomb` | Giấu Mèo Nổ vào chồng bài | P0 · 2s | Tiếng tách khe bài nhét bom vào giữa xấp kèm tiếng rít tàn lửa lén lút. | `TrackType: SFX, single card tucked secretly inside middle of deck with a sinister low metallic lock click and faint fizzling spark, clean studio foley, no music, no vocals` |
| `sys_cat_combo` | Kích hoạt combo 2/3/5 lá mèo | P0 · 2s | Tiếng gạt chập nhiều lá bài cùng lúc kết hợp ánh kình lực lóe sáng. | `TrackType: SFX, multiple cards fanned and slammed together in unison, crisp layered paper thump with a bright jade energy shimmer, studio game foley, no music, no vocals` |

### A2. Phản đòn & Nhịp ván (9 SFX)

| Mã file | Tên SFX | Ưu tiên / Giây | Mục tiêu đầu ra | Prompt (Stable Audio 3) |
|---|---|---:|---|---|
| `sys_nope_t1` | Phản đòn Không! lần 1 | P0 · 2s | Cú chắn kình lực pha lê sắc gọn chặn đứng chiêu đối phương. | `TrackType: SFX, sharp martial arts qi barrier deflection parry, resonant crystal shield block with brisk air cut, clean punchy game sound, no music, no vocals` |
| `sys_nope_t2` | Chồng Không! x2 (Phản lại) | P0 · 2s | Độ cao tần hơn lần 1 với âm kim loại va chát phản công kịch tính. | `TrackType: SFX, escalating higher pitch steel sword clash and bright arcane counter parry impact, tight electric crackle tail, clean game SFX, no music, no vocals` |
| `sys_nope_t3` | Chồng Không! x3+ (Đỉnh điểm) | P0 · 2s | Tiếng vỡ khí trường cộng hưởng sấm rền cao trào cho chuỗi Không! liên tiếp. | `TrackType: SFX, intense triple-stacked counter shockwave, high-tension crystalline gong shatter with crisp thunder snap, punchy game SFX, no music, no vocals` |
| `sys_nope_blocked` | Chiêu bị vô hiệu bởi Không! | P0 · 2s | Âm tụt áp tắt ngóm gọn gàng báo hiệu lá bài vừa đánh mất tác dụng. | `TrackType: SFX, downward pitch fizzle out, energy spell nullified and collapsing into a hollow muted thud, clean UI feedback sound, no music, no vocals` |
| `sys_tick_normal` | Nhịp đếm ngược lượt (bình thường) | P0 · 1s | Tiếng mõ gỗ kết hợp bánh răng đồng hồ thanh mảnh không gây chói tai. | `TrackType: SFX, single crisp dry woodblock clock tick, subtle mechanical escapement click, minimal clean UI timer sound, no music, no vocals` |
| `sys_tick_urgent` | Nhịp đếm ngược gấp (<5s) | P0 · 1s | Tiếng tích tắc kép căng thẳng dồn dập khi sắp hết thời gian lượt. | `TrackType: SFX, urgent high-pitched metallic double stopwatch tick with tight tense resonance, short crisp UI warning cue, no music, no vocals` |
| `sys_turn_self` | Thông báo đến lượt mình | P0 · 2s | Tiếng chuông ngọc bội hai nốt đi lên báo hiệu tới lượt bản thân. | `TrackType: SFX, gentle bright jade wind chime two-note rising accent with subtle warm bell decay, clean subtle game turn cue, no music, no vocals` |
| `sys_reverse_dir` | Đổi chiều vòng đánh | P0 · 2s | Tiếng gió xoay 180 độ mượt mà kết hợp tiếng sáo trúc lướt ngược. | `TrackType: SFX, smooth circular wind swirl whoosh reversing momentum with a brief bamboo chime whip, clean game audio cue, no music, no vocals` |
| `sys_steal` | Giật / cướp lá bài từ địch | P0 · 2s | Tiếng dây xích móc nhẹ giật phắt 1 lá bài từ tay đối thủ về phía mình. | `TrackType: SFX, swift light metal chain zip snatching a playing card out of grip, sharp paper yank and lock snap, studio game SFX, no music, no vocals` |

### A3. Sinh tử & Kết trận (7 SFX)

| Mã file | Tên SFX | Ưu tiên / Giây | Mục tiêu đầu ra | Prompt (Stable Audio 3) |
|---|---|---:|---|---|
| `sys_bomb_alert` | Cảnh báo rút trúng Mèo Nổ | P0 · 3s | Tiếng dây cháy xèo dồn dập kèm nhịp tim trầm tạo áp lực 6 giây gỡ bom. | `TrackType: SFX, urgent hissing gunpowder fuse burning rapidly over deep tense heartbeat thump and sharp danger sting, dramatic game alert, no music, no vocals` |
| `sys_explode` | Mèo Nổ phát nổ loại người chơi | P0 · 4s | Vụ nổ uy lực sâu lắng kết hợp mảnh vỡ khí trường vỡ tan trên bàn 3D. | `TrackType: SFX, massive fiery gunpowder explosion with deep sub-bass punch, sharp crackling blast wave and falling wooden debris tail, cinematic game SFX, no music, no vocals` |
| `sys_defuse_ok` | Gỡ bom thành công | P0 · 3s | Tiếng cắt dây lửa xì tắt ngấm rồi chuyển sang hào quang chân khí giải thoát. | `TrackType: SFX, quick fuse snip extinguishing hiss into a relieved warm golden qi chime and shimmering energy release, clean game SFX, no music, no vocals` |
| `sys_revive` | Hồi sinh quay lại bàn đấu | P0 · 3s | Tiếng luồng linh khí tụ xoáy từ cõi âm dâng lên hồi sinh trang nghiêm. | `TrackType: SFX, mystical rising spirit surge with deep resonant bronze bowl hum and bright ethereal soul rebirth chime, clean game SFX, no music, no vocals` |
| `sys_eliminated` | Người chơi bị loại khỏi ván | P0 · 3s | Tiếng trống đại trầm nặng rơi xuống kèm âm vang u ám đánh dấu gục ngã. | `TrackType: SFX, heavy low funeral taiko drum thud with falling dark bronze gong resonance fading into cold wind, dramatic game cue, no music, no vocals` |
| `sys_victory` | Chiến thắng chung cuộc | P0 · 4s | Tiếng chiêng đồng thắng trận vang dội kèm tràng kiếm ngân hào sảng. | `TrackType: SFX, triumphant grand wuxia brass gong strike layered with bright shimmering jade bells and rising victory energy flourish, clean studio audio, no music, no vocals` |
| `sys_defeat` | Thất bại ván đấu | P0 · 3s | Tiếng dây đàn cổ chùng xuống và tiếng thở dài của kình lực tan biến. | `TrackType: SFX, solemn descending resonant bronze chime and hollow dull wooden drum thud slowly fading out, somber game defeat cue, no music, no vocals` |

### A4. Minigame, Đấu trường 3D & Giao diện (10 SFX)

| Mã file | Tên SFX | Ưu tiên / Giây | Mục tiêu đầu ra | Prompt (Stable Audio 3) |
|---|---|---:|---|---|
| `sys_dice_roll` | Tung xúc xắc 3D | P0 · 2s | Tiếng hai viên xúc xắc ngà lăn nảy giòn giã trên mặt bàn gỗ rồi dừng hẳn. | `TrackType: SFX, two heavy ivory dice rattling briefly then rolling and bouncing realistically to a stop on hardwood table, clean dry studio foley, no music, no vocals` |
| `sys_coin_flip` | Tung đồng xu định mệnh | P0 · 2s | Tiếng búng đồng xu cổ ngân vang cao vút khi xoay tròn và rơi sấp ngửa. | `TrackType: SFX, high metallic ancient bronze coin flicked spinning in air with sustained ringing shimmer then crisp slap landing on wood, studio foley, no music, no vocals` |
| `sys_rps_clash` | Va chạm Kéo-Búa-Bao | P0 · 2s | Cú va chát nội công song chưởng đối đầu trong minigame Thời Khắc Sinh Tử. | `TrackType: SFX, two martial energy palms colliding mid-air, sharp shockwave punch with brief metallic spark burst, clean action SFX, no music, no vocals` |
| `sys_ritual_chime` | Chuông khai đàn Nghi Thức | P0 · 3s | Tiếng chuông bát đồng cổ ngân vang linh thiêng mở màn kích hoạt Nghi Thức. | `TrackType: SFX, sacred temple bronze singing bowl struck cleanly with deep harmonic shimmer and hovering ritual rune hum, clean studio SFX, no music, no vocals` |
| `sys_qte_parry` | Đấu trường 3D: Gạt kiếm QTE | P0 · 1s | Tiếng gạt kiếm sắt va tóe lửa siêu gọn phản hồi cú bấm Space đúng nhịp. | `TrackType: SFX, sharp high-speed steel katana parry clang with bright metallic sparks, ultra tight dry combat foley, no music, no vocals` |
| `sys_qte_qi` | Đấu trường 3D: Tụ khí QTE | P0 · 2s | Tiếng rít chân khí dâng mạnh tụ vào đan điền khi giữ hoặc nhấn tụ lực. | `TrackType: SFX, rapid rising inner qi energy charge swirl with pulsing air wind pressure building to crisp lock, clean game SFX, no music, no vocals` |
| `sys_war_drum` | Đấu trường 3D: Trống trận | P0 · 2s | Nhịp trống trận hào hùng dội xuống đấu trường 3D trước khi ra đòn lớn. | `TrackType: SFX, resonant double war taiko drum strike in an open courtyard, punchy skin snap and deep warm chest boom, clean game SFX, no music, no vocals` |
| `sys_emote` | Bong bóng biểu cảm | P0 · 1s | Tiếng bật bong bóng gỗ/nước vui tai nhẹ nhàng không át gameplay. | `TrackType: SFX, cute crisp wooden pop bubble chime, bright short playful UI notification, clean dry studio audio, no music, no vocals` |
| `sys_chat` | Tin nhắn trò chuyện mới | P0 · 1s | Tiếng gõ trúc siêu mảnh báo tin nhắn chat mới nhẹ nhàng. | `TrackType: SFX, soft tiny bamboo chime click, subtle non-intrusive UI chat ping, clean dry studio sound, no music, no vocals` |
| `sys_ui_click` | Bấm nút giao diện / sảnh | P0 · 1s | Tiếng bấm nút gỗ sơn mài gọn nhẹ cho toàn bộ menu và phòng chờ. | `TrackType: SFX, crisp tactile lacquered wood button click, clean ultra short UI menu press, dry studio audio, no music, no vocals` |

---

## Phần B — 116 SFX Kỹ năng Riêng Từng Lá Bài

### B1. Bộ Cơ Bản — base (8 lá)

| Mã file | Tên SFX | Ưu tiên / Giây | Mục tiêu đầu ra | Prompt (Stable Audio 3) |
|---|---|---:|---|---|
| `card_exploding` | Tẩu Hỏa Nhập Ma (Mèo Nổ) | P0 · 4s | Tiếng bạo phát hỏa khí tẩu hỏa nhập ma bùng nổ dữ dội đốt cháy chân khí. | `TrackType: SFX, raging inner fire qi eruption exploding outward with roaring crimson flame burst and crackling embers, dramatic wuxia disaster SFX, no music, no vocals` |
| `card_defuse` | Cửu Dương Chân Kinh (Gỡ Bom) | P0 · 3s | Âm thanh chín luồng dương khí ấm áp bao bọc dập tắt hỏa độc bom nổ. | `TrackType: SFX, warm radiant nine-suns qi barrier sweeping inward to calm and seal a volatile flame with golden chime resonance, clean game SFX, no music, no vocals` |
| `card_attack` | Lưu Tinh Trảm Nguyệt (Tấn Công x2) | P0 · 2s | Hai đường kiếm khí sao băng chém xoẹt liên hoàn ép người kế rút +2. | `TrackType: SFX, two rapid crescent sword qi slashes slicing across air in quick double combo, razor steel whistle and sharp impact, clean wuxia SFX, no music, no vocals` |
| `card_skip` | Lăng Ba Vi Bộ (Bỏ Lượt) | P0 · 2s | Tiếng khinh công lướt sóng để lại tàn ảnh nhẹ bẫng thoát lượt trong chớp mắt. | `TrackType: SFX, weightless agile silk robe dash whoosh with soft water-surface step ripple and airy mirage vanish, clean wuxia SFX, no music, no vocals` |
| `card_favor` | Hấp Tinh Đại Pháp (Xin Bài) | P0 · 2s | Âm thanh xoáy hút nội công kéo cưỡng bức một lá bài từ tay đối thủ về. | `TrackType: SFX, magnetic qi vortex suction pull dragging object across air ending in a crisp catching snap, dark wuxia spell SFX, no music, no vocals` |
| `card_shuffle` | Bát Quái Mê Trận (Xáo Bài) | P0 · 2s | Tiếng trận pháp bát quái xoay chuyển lốc xoáy trộn tung cả chồng bài. | `TrackType: SFX, swirling eight-trigram stone disc rotation combined with fast whirlwind card flutter shuffle, crisp studio game SFX, no music, no vocals` |
| `card_future` | Thiên Nhãn Thông (Thấu Thị Tương Lai x3) | P0 · 2s | Tiếng khai mở con mắt thứ ba quét sáng 3 lá đỉnh với âm pha lê thanh thoát. | `TrackType: SFX, mystical third-eye activation chime followed by three quick ascending crystalline scan pulses, ethereal clear SFX, no music, no vocals` |
| `card_nope` | Đẩu Chuyển Tinh Di (Không!) | P0 · 2s | Tiếng xoay chuyển tinh tú gạt phăng đòn đánh đối phương ra ngoài quỹ đạo. | `TrackType: SFX, sharp starlight shield deflection whip snapping incoming energy aside with crisp metallic ring, tight punchy SFX, no music, no vocals` |

### B2. Hắc Ám Ma Hỏa — imploding (5 lá)

| Mã file | Tên SFX | Ưu tiên / Giây | Mục tiêu đầu ra | Prompt (Stable Audio 3) |
|---|---|---:|---|---|
| `card_imploding` | Hắc Ám Ma Hỏa (Mèo Sập Nguồn) | P0 · 4s | Tiếng hố đen hút ngược không khí tụ âm đặc quánh rồi bóp nát sập nguồn. | `TrackType: SFX, heavy gravity singularity vacuum sucking air inward with dark sub-bass groan before collapsing in a crushing implosion shockwave, cinematic SFX, no music, no vocals` |
| `card_reverse` | Thái Cực Nghịch Chuyển (Đảo Chiều) | P0 · 2s | Âm thanh thái cực xoay ngược chiều âm dương êm mượt mà đầy nội lực. | `TrackType: SFX, balanced yin-yang energy disc spinning backward, sweeping wind reversal with gentle wooden clack and jade hum, clean wuxia SFX, no music, no vocals` |
| `card_drawBottom` | Hải Để Lao Nguyệt (Rút Từ Đáy) | P1 · 2s | Tiếng lặn xuống đáy nước sâu vớt trăng kèm cú rút bài từ đáy chồng. | `TrackType: SFX, deep underwater plunge bubble swirl lifting upward with crisp bottom card slide snap, mystical aquatic wuxia SFX, no music, no vocals` |
| `card_targetedAttack` | Độc Cô Cửu Kiếm (Tấn Công Chỉ Định) | P1 · 2s | Tiếng chỉ điểm khóa mục tiêu sắc lẹm rồi phóng thương kiếm đâm xuyên thẳng. | `TrackType: SFX, sharp target lock sword ping followed by piercing supersonic lance thrust slicing straight through air, tight martial SFX, no music, no vocals` |
| `card_alterFuture` | Nghịch Chuyển Thiên Cơ (Biến Đổi Tương Lai) | P1 · 2s | Tiếng bánh răng thiên cơ đảo vị trí ba lá bài trên không trung. | `TrackType: SFX, celestial gears shifting three floating cards into new order with crystalline chime clicks, mystical clean game SFX, no music, no vocals` |

### B3. Kim Thiền Thoát Xác — streaking (9 lá)

| Mã file | Tên SFX | Ưu tiên / Giây | Mục tiêu đầu ra | Prompt (Stable Audio 3) |
|---|---|---:|---|---|
| `card_streaking` | Kim Thiền Thoát Xác (Mèo Cảm Tử) | P1 · 2s | Tiếng vỏ kén vàng cứng khép kín bao bọc giữ an toàn quả bom trong tay. | `TrackType: SFX, golden cicada amber shell crystallizing shut around danger with soft cicada ring and solid protective lock click, clean SFX, no music, no vocals` |
| `card_superSkip` | Thần Hành Bách Biến (Siêu Bỏ Lượt) | P1 · 2s | Tiếng tia sét lóe sáng lướt biến mất tức thì thoát toàn bộ lượt đang gánh. | `TrackType: SFX, sudden electric thunderclap flash dash vanishing instantly through storm wind, crisp high-speed teleport escape SFX, no music, no vocals` |
| `card_seeFuture5` | Ngũ Nhãn Thiên Cơ (Thấu Thị Tương Lai x5) | P1 · 2s | Năm nhịp quét thiên nhãn dồn dập nhanh tay soi sâu 5 lá đỉnh. | `TrackType: SFX, radiant prophetic eye chime followed by five fast crisp harmonic glass scan pings rising in clarity, clean game SFX, no music, no vocals` |
| `card_alterFuture5` | Kỳ Môn Độn Giáp (Biến Đổi Tương Lai x5) | P1 · 3s | Tiếng la bàn kỳ môn xoay khóa 5 tầng trận đồ tái sắp xếp vận mệnh. | `TrackType: SFX, intricate brass feng-shui compass dials spinning and locking five rapid arcane clicks with soft cosmic hum, clean game SFX, no music, no vocals` |
| `card_swapTopBottom` | Di Hoa Tiếp Mộc (Thay Đầu Tráo Đuôi) | P2 · 2s | Tiếng hai luồng gió chéo hình số 8 hoán đổi lá đỉnh và lá đáy chồng. | `TrackType: SFX, twin criss-crossing bamboo whip whooshes swapping two cards smoothly in figure-eight motion with crisp double snap, studio foley, no music, no vocals` |
| `card_catomicBomb` | Thiên Lôi Phá Trận (Bom Nguyên Tử) | P0 · 4s | Tiếng sấm sét trời giáng kéo toàn bộ Mèo Nổ từ đáy trào lên đỉnh chồng. | `TrackType: SFX, roaring sky thunderbolt strike erupting upward with rising nuclear qi shockwave and violent rapid card cascade, epic game SFX, no music, no vocals` |
| `card_curseCatButt` | Điểm Huyệt Bế Nhãn (Gây Mù) | P1 · 2s | Hai cú điểm huyệt lẹ làng kèm luồng khói tối che mờ tầm nhìn đối thủ. | `TrackType: SFX, two crisp acupoint finger strikes snapping shut vision followed by dark muted wind veil lowering over ears, stealth wuxia SFX, no music, no vocals` |
| `card_garbageCollection` | Vạn Kiếm Quy Tông (Thu Gom Bài) | P1 · 3s | Tiếng muôn kiếm xoay vòng hút các lá bài cả bàn bay tụ về giữa chồng. | `TrackType: SFX, swirling cyclone of metallic sword rings drawing scattered cards back into one central stack slam, dynamic wuxia SFX, no music, no vocals` |
| `card_mark` | Thiên Lý Truy Tung (Đánh Dấu) | P2 · 2s | Tiếng phóng tiêu bạc ghim trúng lá bài làm lộ diện vị trí địch. | `TrackType: SFX, swift silver throwing dart whistling and pinning cleanly into cardstock with bright tracking ping, tight studio SFX, no music, no vocals` |

### B4. Anh Hùng Tụ Nghĩa — barking (6 lá)

| Mã file | Tên SFX | Ưu tiên / Giây | Mục tiêu đầu ra | Prompt (Stable Audio 3) |
|---|---|---:|---|---|
| `card_towerOfPower` | Kim Chung Trạo (Tháp Quyền Lực) | P1 · 3s | Tiếng chuông vàng khổng lồ úp xuống bảo vệ thân thể miễn mọi cướp bóc. | `TrackType: SFX, heavy golden temple bell slamming down around warrior creating an impenetrable ringing dome shield, majestic wuxia SFX, no music, no vocals` |
| `card_potluck` | Anh Hùng Tụ Nghĩa (Góp Bài Chung) | P2 · 2s | Tiếng nhiều tay bài từ các hướng bàn đồng loạt ném tụ lên đỉnh chồng. | `TrackType: SFX, lively cascade of multiple playing cards tossed from around a table landing sequentially atop central deck, clean dry foley, no music, no vocals` |
| `card_illTakeThat` | Diệu Thủ Không Không (Lá Đó Của Tớ!) | P1 · 2s | Tiếng tơ nhện mảnh vút qua giật thót lá bài địch vừa rút về tay mình. | `TrackType: SFX, razor-thin silk shadow thread zipping silently then yanking a card smoothly with cheeky crisp snap, agile stealth SFX, no music, no vocals` |
| `card_shareFuture` | Truyền Âm Nhập Mật (Chia Sẻ Tương Lai) | P2 · 2s | Tiếng sóng truyền âm thầm thì qua không trung kết nối tầm nhìn với người kế. | `TrackType: SFX, telepathic qi pulse traveling smoothly through air with soft dual glass chime resonance, subtle mystic communication SFX, no music, no vocals` |
| `card_bury` | Mai Hoa Ẩn Tích (Kho Báu Chôn Giấu) | P2 · 2s | Tiếng cánh hoa mai rụng nhẹ phủ lấp chôn giấu lá bài vào sâu trong chồng. | `TrackType: SFX, soft fluttering plum blossom breeze tucking a card deep inside deck with quiet earth settle thud, gentle clean foley, no music, no vocals` |
| `card_personalAttack` | Thất Thương Quyền (Tự Vả) | P1 · 2s | Ba cú đấm nội thương dội ngược lên chính bản thân gánh +3 lượt. | `TrackType: SFX, three heavy blunt martial fist body blows rebounding inward with visceral low chest thuds, punchy fighting game foley, no music, no vocals` |

### B5. Cửu Chuyển Hoàn Hồn — zombie (7 lá)

| Mã file | Tên SFX | Ưu tiên / Giây | Mục tiêu đầu ra | Prompt (Stable Audio 3) |
|---|---|---:|---|---|
| `card_zombieKitten` | Cửu Chuyển Hoàn Hồn (Mèo Xác Sống) | P0 · 3s | Tiếng chiêu hồn âm dương xoay chuyển vừa gỡ bom vừa kéo đồng đội sống dậy. | `TrackType: SFX, eerie green necromantic soul lantern flare cutting explosion into a resonant underworld resurrection chime, dark mystic SFX, no music, no vocals` |
| `card_feedTheDead` | Truyền Công Tục Mệnh (Nuôi Xác Sống) | P1 · 3s | Nhiều dòng linh khí từ cả bàn chảy dồn về một người đã chết. | `TrackType: SFX, converging spectral spirit streams siphoning energy from multiple directions into a cold hollow vessel, haunting game SFX, no music, no vocals` |
| `card_clone` | Bắc Minh Đoạt Ảnh (Nhân Bản) | P1 · 2s | Tiếng nước xoáy phản chiếu nhân đôi hiệu ứng lá bài vừa đánh ngay lập tức. | `TrackType: SFX, liquid water mirror ripple splitting cleanly into two synchronized bright arcane echo pings, slick clean game SFX, no music, no vocals` |
| `card_digDeeper` | Thám Nang Thủ Vật (Đào Sâu Hơn) | P2 · 2s | Tiếng sột soạt lật gạt lá thứ nhất để bốc chọn lá thứ hai dưới đáy nông. | `TrackType: SFX, subtle cloth pouch rummage lifting top card aside to snap second card cleanly out, tactile dry studio foley, no music, no vocals` |
| `card_graveRobber` | Đoạt Bảo Cổ Mộ (Đào Mộ) | P1 · 3s | Tiếng nắp quan tài đá cổ trượt mở nặng nề cho cả bàn tranh bốc bài bỏ. | `TrackType: SFX, heavy ancient stone tomb lid grinding open with dusty eerie wind rush and dry bone rattle, atmospheric foley, no music, no vocals` |
| `card_attackDead` | U Minh Quỷ Trảo (Tấn Công Xác Sống) | P1 · 2s | Tiếng quỷ trảo xé rách không khí ghê rợn nhân uy lực theo số người chết. | `TrackType: SFX, chilling spectral ghost claw screech slashing hard across air with dark sub-bass swipe, scary wuxia combat SFX, no music, no vocals` |
| `card_clairvoyance` | Tuệ Nhãn Quán Âm (Tiên Tri) | P2 · 2s | Tiếng tia quét X-quang linh nhãn rọi đúng vị trí bom vừa giấu phát sáng. | `TrackType: SFX, piercing serene sonar crystal sweep locking onto hidden bomb pulse inside stack, crisp clean sci-wuxia SFX, no music, no vocals` |

### B6. Giang Hồ Kỳ Bảo — custom (27 lá)

| Mã file | Tên SFX | Ưu tiên / Giây | Mục tiêu đầu ra | Prompt (Stable Audio 3) |
|---|---|---:|---|---|
| `card_heavenlyInferno` | Liệt Hỏa Phần Thiên (Đẩy Nhanh Tiến Độ) | P0 · 4s | Bão lửa thiêng từ trời giáng thiêu rụi nửa chồng bài an toàn trong chốc lát. | `TrackType: SFX, apocalyptic heavenly firestorm roaring down from sky incinerating stacks of paper with intense crackling blaze, epic game SFX, no music, no vocals` |
| `card_megaBomb` | Thiên Kiếp Ma Hỏa (Siêu Bom Địa Ngục) | P0 · 4s | Sóng xung kích địa ngục quét toàn bàn ép cả bàn nộp Gỡ Bom hoặc nổ. | `TrackType: SFX, cataclysmic hellfire shockwave detonating outward in concentric fiery blast rings with deep earth tremor, massive game SFX, no music, no vocals` |
| `card_discardTwoRandom` | Phá Khí Chỉ (Hủy Bài) | P1 · 2s | Hai tia chỉ kình bắn vỡ vụn ngẫu nhiên hai lá trên tay đối thủ. | `TrackType: SFX, twin rapid qi finger needle blasts shattering two cards cleanly with sharp air cracks, crisp martial SFX, no music, no vocals` |
| `card_drawToFive` | Tụ Khí Quy Nguyên (Phước Lành Vũ Trụ) | P1 · 2s | Dòng chân khí hút liên hoàn hàng loạt lá bài bay mượt vào tay đủ 5 lá. | `TrackType: SFX, smooth escalating cascade of four quick card draws spiraling upward with warm healing aura shimmer, clean game SFX, no music, no vocals` |
| `card_drawThreePutOneBottom` | Tam Hoa Tụ Đỉnh (Thiên Sứ Ban Phước) | P2 · 2s | Ba tiếng rút nhẹ nhàng thanh khiết rồi 1 tiếng thả gọn xuống đáy chồng. | `TrackType: SFX, three delicate angelic card flutters followed by one soft settled tuck downward with bright lotus chime, clean game SFX, no music, no vocals` |
| `card_luckyDefuse` | Phúc Duyên Chân Kinh (Gỡ Bom May Mắn) | P1 · 3s | Tiếng gỡ bom rực rỡ kèm tiếng cười cỏ 4 lá may mắn nhét bom sang tay địch. | `TrackType: SFX, sparkling lucky chime flourish disarming fiery fuse and zipping bomb away with bright playful snap, clean game SFX, no music, no vocals` |
| `card_greedyTrade` | Dục Hỏa Tham Lang (Tham Lam) | P2 · 2s | Tiếng sói tham lam đớp lấy 2 lá sau khi quăng mồi 1 lá ra trước. | `TrackType: SFX, quick tossed card bait followed by aggressive wolf snap grabbing two cards back sharply, fierce compact foley, no music, no vocals` |
| `card_divinePower` | Tứ Tượng Thần Thông (Lá Vạn Năng) | P1 · 3s | Tiếng bốn linh thú Thanh Long-Bạch Hổ-Chu Tước-Huyền Vũ cộng hưởng hội tụ. | `TrackType: SFX, majestic four elemental beasts energy convergence blending wind dragon swoosh and fierce thunder pulse into a bright emblem chime, epic SFX, no music, no vocals` |
| `card_countdown` | Vô Thường Thôi Mệnh (Hướng Đến Hồi Kết) | P1 · 3s | Tiếng đồng hồ cát đổ ngược rùng rợn phát lộ toàn bộ vị trí bom trong chồng. | `TrackType: SFX, eerie hourglass sand rush reversing time with resonant hollow bell pulses lighting up hidden dangers, suspense game SFX, no music, no vocals` |
| `card_randomSteal` | Tiện Thủ Khiên Dương (Móc Túi) | P1 · 1s | Cú chộp lẹ như cắt móc trộm đúng 1 lá ngẫu nhiên của đối thủ. | `TrackType: SFX, lightning quick sleight-of-hand finger snap snatching one card neatly from sleeve, dry crisp studio foley, no music, no vocals` |
| `card_counterNope` | Tuyệt Chuyển Tinh Di (Không Đâu Nha!) | P0 · 2s | Tiếng lá hy sinh bốc cháy kèm cú đập khiên khóa chết Không! thường của địch. | `TrackType: SFX, crisp paper sacrifice burn snap fusing into a heavy obsidian shield lock slam that seals counterspells, punchy wuxia SFX, no music, no vocals` |
| `card_instantDraw` | Tốc Thủ Thám Nang (Rút Chớp Nhoáng) | P1 · 1s | Tiếng tia điện xẹt rút bài ngoài lượt cực nhanh chưa kịp chớp mắt. | `TrackType: SFX, electric static zip dash snapping one playing card instantly in fraction of a second, crisp tight game SFX, no music, no vocals` |
| `card_mulliganSelf` | Tẩy Tủy Dịch Cân (Thay Đổi Số Phận) | P2 · 3s | Lốc xoáy nội công tẩy sạch toàn bộ bài cũ rồi tái tạo loạt bài mới. | `TrackType: SFX, cleansing swirling cyclone blowing old hand away then showering fresh crisp cards into palm, renewing wuxia SFX, no music, no vocals` |
| `card_reflect` | Càn Khôn Đại Na Di (Gương Phản Chiếu) | P1 · 2s | Tiếng gương bát giác hấp thu rồi bật dội ngược nguyên kình lực vào kẻ tấn công. | `TrackType: SFX, resonant crystal hex mirror absorbing kinetic force briefly then ricocheting high-speed beam straight back, clean wuxia SFX, no music, no vocals` |
| `card_lootCorpse` | Thừa Hỏa Đả Kiếp (Quà Của Kẻ Chết) | P2 · 2s | Tiếng vuốt chim ưng xà xuống tro tàn cướp 2 lá từ người vừa bị loại. | `TrackType: SFX, scavenging iron talons diving through lingering smoke embers to snatch two cards greedily, gritty stealth foley, no music, no vocals` |
| `card_freeze` | Hàn Băng Chưởng (Đóng Băng) | P1 · 2s | Tiếng chưởng băng lạnh thấu xương kết tinh đóng cứng người chơi 1 lượt. | `TrackType: SFX, sub-zero frost palm blast instantly freezing air into solid crackling ice prison crystal lock, sharp cold SFX, no music, no vocals` |
| `card_halveRandomHand` | Vô Ảnh Phá Công (Nhát Chém Ân Huệ) | P2 · 2s | Một đường kiếm vô hình lướt ngọt chém đứt đôi nửa xấp bài trên tay địch. | `TrackType: SFX, invisible whisper-quiet razor blade slicing cleanly across stacked paper cutting it in half with delayed fall, crisp foley, no music, no vocals` |
| `card_sacrificeDefuse` | Huyết Tế Hoán Mệnh (Huyết Tế) | P2 · 3s | Tiếng hiến tế 2 lá máu lửa đổi lấy bình an tạm thời trước quả bom. | `TrackType: SFX, dark blood-fire sacrifice flame consuming two cards quickly then sealing lethal explosion pulse shut, intense mystic SFX, no music, no vocals` |
| `card_mulliganAll` | Thiên Địa Tái Tạo (Thần Linh Định Đoạt) | P1 · 3s | Cơn bão thiên địa quét sạch tay bài toàn bộ bàn rồi chia lại từ đầu. | `TrackType: SFX, grand cosmic gale sweeping across whole arena swirling every card skyward then raining new hands down, epic game SFX, no music, no vocals` |
| `card_buryAllDefuses` | Phế Công Tán Kinh (No Defuse!) | P1 · 3s | Tiếng kình lực tước đoạt đẩy toàn bộ Gỡ Bom của cả bàn trả về chồng. | `TrackType: SFX, authoritative downward qi slam stripping golden shields from all players and burying them back inside deck, dramatic SFX, no music, no vocals` |
| `card_inspectHand` | Tha Tâm Thông (Soi Mói) | P2 · 2s | Tiếng thấu tâm nhẹ bẫng lật mở tâm trí soi hết bài trên tay 1 địch. | `TrackType: SFX, soft mind-reading psychic shimmer fanning open a target's hidden hand like rustling parchment, crisp quiet SFX, no music, no vocals` |
| `card_counterSteal` | Tương Kế Tựu Kế (Bắt Quả Tang) | P1 · 2s | Tiếng bẫy phản kẹp cổ tay kẻ trộm rồi giật ngược lại 2 lá bài của hắn. | `TrackType: SFX, sudden wrist-trap snare snap catching thief mid-grab followed by swift double card snatch back, sharp tactile foley, no music, no vocals` |
| `card_guardedSteal` | Minh Tu Sạn Đạo (Cướp Có Tâm) | P2 · 2s | Tiếng đánh lạc hướng bên trái rồi lén luồn tay cướp 2 lá bên phải. | `TrackType: SFX, decoy pebble clink to one side while quick stealth hand smoothly slides two cards out from behind shield, clean studio foley, no music, no vocals` |
| `card_massRevive` | Vạn Linh Tái Thế (Phục Sinh Toàn Bàn) | P1 · 4s | Âm vang đại pháp hồi sinh hàng loạt linh hồn người chơi bị loại trở lại bàn. | `TrackType: SFX, radiant temple bell chorus resonance sweeping golden spirit wind over arena reviving multiple fallen souls simultaneously, epic clean SFX, no music, no vocals` |
| `card_randomAttack` | Bắn Chỉ Thiên (Nhắm Mắt Chơi Bừa) | P2 · 2s | Tiếng mũi tên bắn thẳng lên trời xoáy lung tung rồi cắm phập ngẫu nhiên. | `TrackType: SFX, whistling arrow shot straight up into clouds spiraling wildly then diving fast to strike randomly on wood, dynamic game SFX, no music, no vocals` |
| `card_birthdayGift` | Hồng Bao Mừng Thọ (Quà Sinh Nhật) | P2 · 2s | Tiếng xé phong bao lì xì đỏ rộn ràng kéo bài trùng loại cả bàn nộp lại. | `TrackType: SFX, festive crisp red envelope tear with cheerful firework crackle pop drawing matching cards into pile, bright playful foley, no music, no vocals` |
| `card_rpsAllIn` | Thời Khắc Sinh Tử (Quyết Đấu Oẳn Tù Tì) | P0 · 3s | Tiếng chiêng báo tử quyết đấu tay đôi cược toàn bộ bài trên tay đầy kịch tính. | `TrackType: SFX, intense showdown bronze gong boom over sharp tense blade draw signaling an all-in life-or-death duel, dramatic wuxia SFX, no music, no vocals` |

### B7. Tuyệt Mệnh Cơ Quan — trap (5 lá)

| Mã file | Tên SFX | Ưu tiên / Giây | Mục tiêu đầu ra | Prompt (Stable Audio 3) |
|---|---|---:|---|---|
| `card_qiDispersion` | Tán Công Độc (Bẫy Phá Bài) | P1 · 2s | Tiếng bình độc vỡ xì hơi tím ăn mòn làm tan rã 2 lá bài trong tay. | `TrackType: SFX, glass poison vial shattering under pressure releasing sizzling purple acid mist that dissolves two cards, sinister game SFX, no music, no vocals` |
| `card_exposedHand` | Thiên Cơ Bại Lộ (Bẫy Lộ Thiên) | P2 · 2s | Tiếng đèn pha cơ quan bật sáng rọi lật hết bài trên tay trong 2 vòng. | `TrackType: SFX, mechanical trap spring snapping open a blinding spotlight beam revealing entire hand cleanly, sharp suspense cue, no music, no vocals` |
| `card_choiceTrap` | Tuyệt Mệnh Cơ Quan (Bẫy Sinh Tử) | P1 · 2s | Tiếng hàm kẹp sắt bẫy cơ quan sập răng rắc ép chọn mất Gỡ Bom hoặc hết bài. | `TrackType: SFX, heavy iron bear-trap jaws snapping shut violently with taut spring recoil and cold metal clang, brutal trap foley, no music, no vocals` |
| `card_trapSwapPoorest` | Huyết Trì Hoán Mệnh (Bẫy Sập Đổi Tay Ít Nhất) | P2 · 3s | Tiếng sập hố bẫy xoáy lộn người tráo sạch tay bài với người ít lá nhất. | `TrackType: SFX, trapdoor floor dropping open into swirling bloody vortex teleporting and swapping two hands instantly, dark dramatic SFX, no music, no vocals` |
| `card_trapMutualWipe` | Đồng Quy Vu Tận (Song Sát Tốc Hành) | P2 · 3s | Tiếng hai dây thuốc nổ cháy chung cùng phát nổ quét sạch tay hai người. | `TrackType: SFX, twin hissing fuses burning fast into simultaneous fiery cross-explosion vaporizing both card hands together, punchy SFX, no music, no vocals` |

### B8. Tuyệt Cảnh — noDefuse (5 lá)

| Mã file | Tên SFX | Ưu tiên / Giây | Mục tiêu đầu ra | Prompt (Stable Audio 3) |
|---|---|---:|---|---|
| `card_noDefuseNope` | Tuyệt Cảnh: Bất Động Minh Vương (Từ Chối!) | P1 · 2s | Tiếng tượng đá lửa rực chắn đứng mọi đòn mà Không! thường không thể phá. | `TrackType: SFX, blazing stone guardian wall erupting into fiery barrier slam locking out normal counterspells, solid heavy impact SFX, no music, no vocals` |
| `card_noDefuseSteal` | Tuyệt Cảnh: Song Thủ Đoạt Hồn (Cướp Liều x2) | P1 · 2s | Tiếng song trảo đỏ rực lao tới xé cướp liền 2 lá khi thân không Gỡ Bom. | `TrackType: SFX, desperate crimson double claws slashing forward and ripping two cards violently in one quick motion, fierce game SFX, no music, no vocals` |
| `card_noDefuseAttack` | Tuyệt Cảnh: Nghịch Lân Tụ Lực (Liều Mạng) | P2 · 2s | Tiếng rồng gầm liều lĩnh dồn tụ sức rút liên hoàn 1-5 lá giữa lằn ranh sinh tử. | `TrackType: SFX, fierce dragon scale energy surge charging up adrenaline rush for reckless multi-card pull, intense wuxia SFX, no music, no vocals` |
| `card_noDefuseFuture` | Tuyệt Cảnh: Phá Vọng Thiên Nhãn (Thấu Thị Vũ Trụ) | P2 · 3s | Tiếng hỏa nhãn quét soi 5 lá đầu rồi thiêu hủy xèo 2 lá nguy hiểm nhất. | `TrackType: SFX, crimson eye beam scanning five cards rapidly then scorching and burning away two chosen cards to ash, crisp dramatic SFX, no music, no vocals` |
| `card_noDefuseRescue` | Tuyệt Cảnh: Cứu Viện Giang Hồ (Cầu Cứu Gỡ Bom) | P0 · 3s | Tiếng pháo hiệu cầu cứu bay vút lên kèm sợi xích kéo Gỡ Bom của đồng đạo tới cứu. | `TrackType: SFX, urgent crimson distress flare whistling skyward followed by swift grappling hook yanking golden rescue shield to disarm bomb, cinematic SFX, no music, no vocals` |

### B9. Tàn Thủ — lowHand (5 lá)

| Mã file | Tên SFX | Ưu tiên / Giây | Mục tiêu đầu ra | Prompt (Stable Audio 3) |
|---|---|---:|---|---|
| `card_lowHandNope` | Tàn Thủ: Diệt Thế Đẩu Chuyển (Tuyệt Mệnh!) | P0 · 3s | Tiếng xung chấn EMP tàn thủ nghiền nát cả vụ nổ Mèo Nổ lẫn lá Gỡ Bom. | `TrackType: SFX, devastating shockwave crush slamming down to nullify even an exploding bomb mid-blast with deep metallic bass drop, epic game SFX, no music, no vocals` |
| `card_lowHandAttack` | Tàn Thủ: Hấp Khí Quy Nhất (Bứt Tốc) | P2 · 2s | Tiếng hút khí bứt tốc rút liên tục bù đầy tay bằng người nhiều bài nhất. | `TrackType: SFX, turbocharged vacuum air intake rapidly drawing a burst of cards back into an empty hand, kinetic game SFX, no music, no vocals` |
| `card_lowHandFuture` | Tàn Thủ: Thiên Cơ Độc Chiếu (Thiên Lý Nhãn) | P2 · 2s | Tia laser tụ điểm sắc bén quét xuyên thấu 3 lá đầu và định vị mọi quả bom. | `TrackType: SFX, hyper-focused glowing laser sight ping piercing deck to pinpoint every bomb position cleanly, sharp bright SFX, no music, no vocals` |
| `card_lowHandSkip` | Tàn Thủ: Đạp Tuyết Vô Ngân (Bước Đường Cùng) | P2 · 2s | Tiếng đốt sạch bài tàn dư hóa làn khói tuyết bay biến mất thoát nhiều lượt. | `TrackType: SFX, desperate flame puff burning remaining cards to ash while light snow wind carries footsteps effortlessly away, crisp wuxia SFX, no music, no vocals` |
| `card_lowHandDefuse` | Tàn Thủ: Phượng Hoàng Niết Bàn (Cơ Hội Thứ 2) | P0 · 4s | Tiếng phượng hoàng gáy rực lửa niết bàn hóa giải bom và ban thêm 4 lá mới. | `TrackType: SFX, majestic fiery phoenix cry bursting through smoke to disarm explosion and shower four bright regenerating card draws, triumphant SFX, no music, no vocals` |

### B10. Huyền Cảnh Môi Trường — environment (9 lá)

| Mã file | Tên SFX | Ưu tiên / Giây | Mục tiêu đầu ra | Prompt (Stable Audio 3) |
|---|---|---:|---|---|
| `card_envBottomDraw` | Hải Để Huyền Cảnh | P1 · 3s | Tiếng thủy triều dâng tràn ngập bàn đấu chuyển luật rút bài từ dưới đáy. | `TrackType: SFX, deep ocean tide sweeping smoothly over arena turning soundscape submerged with resonant whale-like water chime, ambient activation SFX, no music, no vocals` |
| `card_envOpenTop` | Quan Tinh Đài | P1 · 3s | Tiếng thiên văn đài mở mái vòm sao lật ngửa lá trên đỉnh cho cả bàn thấy. | `TrackType: SFX, celestial observatory dome sliding open with starry crystal resonance illuminating top card in clear bright chime, clean SFX, no music, no vocals` |
| `card_envSilentValley` | Tĩnh Tâm Cốc | P1 · 3s | Tiếng sáo gió thung lũng trầm tĩnh thiết lập giới hạn mỗi lượt chỉ 1 lá. | `TrackType: SFX, serene valley wind chime dampening noise into a calm single resonant temple bell damping vibration, peaceful domain SFX, no music, no vocals` |
| `card_envFrozenSanctum` | Hàn Băng Tuyệt Địa | P1 · 3s | Tiếng sương giá lan đóng băng mặt bàn cấm toàn bộ hành vi cướp và xin bài. | `TrackType: SFX, spreading frost crystallization crackling across entire tabletop locking perimeter in solid glacial ice barrier, crisp cold SFX, no music, no vocals` |
| `card_envHandLimit` | Cửu Trọng Thiên Áp | P1 · 3s | Tiếng áp lực trọng trường chín tầng trời đè nặng xuống bàn ép giữ tối đa 5 lá. | `TrackType: SFX, heavy nine-heavens gravity field humming downward and pressing heavily onto arena with deep tectonic rumble, weighty domain SFX, no music, no vocals` |
| `card_envShuffleOnDraw` | Vô Tận Mê Trận | P1 · 3s | Tiếng mê cung đá xoay vòng đảo lộn phương hướng mỗi lần có người rút bài. | `TrackType: SFX, rotating labyrinth stone mechanism grinding swiftly with swirling mirage wind and continuous phantom shuffle hum, mysterious SFX, no music, no vocals` |
| `card_envDiscardTax` | Huyết Lệ Đoạn Nhai | P1 · 3s | Tiếng gió vách đá gào rít kèm thuế máu đòi hỏi bỏ thêm 1 lá mỗi khi đánh. | `TrackType: SFX, harsh cliffside wind howling over sharp bloodstone blade toll demanding sacrifice tribute each play, grim wuxia domain SFX, no music, no vocals` |
| `card_envTripleDraw` | Vạn Kiếp Lôi Trì | P1 · 3s | Tiếng hồ sấm sét rền vang liên hồi ép mỗi lượt buộc rút tới 3 lá bài. | `TrackType: SFX, crackling lightning pool humming with triple electric thunder arcs snapping overhead in rapid succession, intense domain SFX, no music, no vocals` |
| `card_envEndlessDungeon` | U Minh Thâm Ngục (Ngục Tối Vô Tận) | P1 · 3s | Tiếng song sắt ngục tối sập khóa nặng nề chờ phán xét xúc xắc đầu lượt. | `TrackType: SFX, massive rusted dungeon iron gate slamming shut with echoing underground chain clank and grim curse drone, dark domain SFX, no music, no vocals` |

### B11. Nghi Thức Cổ Tự — ritual (11 lá)

| Mã file | Tên SFX | Ưu tiên / Giây | Mục tiêu đầu ra | Prompt (Stable Audio 3) |
|---|---|---:|---|---|
| `card_ritualSupremeOrder` | Nghi Thức: Chí Tôn Lệnh (Nghi Thức: Kiên Định) | P0 · 4s | Tiếng thánh lệnh hoàng kim giáng ấn miễn tử bom trong 5 lượt uy nghiêm. | `TrackType: SFX, imperial golden seal stamping down over sacred ritual chime creating an invincible golden shield aura for five turns, majestic SFX, no music, no vocals` |
| `card_ritualEqualizeCurse` | Nghi Thức: Chuyển Họa Vi Phúc (Nghi Thức: Tàn Phá) | P2 · 3s | Tiếng cán cân công lý dao động rít rồi chặt bớt tay bài mọi đối thủ. | `TrackType: SFX, heavy brass balance scales swinging swiftly and locking level with sharp curse shockwave cutting excess cards, dark ritual SFX, no music, no vocals` |
| `card_ritualForbiddenSeal` | Nghi Thức: Thái Thượng Vong Tình (Nghi Thức: Câm Lặng) | P1 · 4s | Tiếng cấm ấn phong thần giáng xuống xóa vĩnh viễn một loại bài khỏi ván. | `TrackType: SFX, ancient forbidden stone monolith crashing down to silence and erase one spell type permanently in deep resonant void pulse, epic SFX, no music, no vocals` |
| `card_ritualTribute` | Nghi Thức: Vạn Bang Triều Cống (Nghi Thức: Khai Nhãn) | P2 · 3s | Tiếng các tia ánh sáng triều cống quét soi tay địch và hút cống phẩm về. | `TrackType: SFX, radiating golden tribute beams scanning enemy hands and pulling chosen offerings smoothly to center under bright chime, clean SFX, no music, no vocals` |
| `card_ritualSoulPurge` | Nghi Thức: Thanh Tẩy Linh Hồn (Nghi Thức: Thanh Tẩy) | P2 · 3s | Tiếng lửa thanh tẩy quét sạch và thu gom toàn bộ tàn dư bài của người đã chết. | `TrackType: SFX, purifying white flame sweep gathering drifting spirit cards from fallen players with serene crystal wind chime, clean ritual SFX, no music, no vocals` |
| `card_ritualUndeadShield` | Nghi Thức: Khế Ước Tử Sĩ (Nghi Thức: Tà Thuật) | P2 · 3s | Tiếng ký khế ước máu triệu hồi tử sĩ đứng chắn thay mạng một lần. | `TrackType: SFX, dark blood pact quill scratch sealing an eerie undead guardian spirit rising calmly with metallic bone shield clink, occult SFX, no music, no vocals` |
| `card_ritualDecay` | Nghi Thức: Huyết Tế Suy Vong (Nghi Thức: Suy Vong) | P2 · 3s | Tiếng hiến tế các lá bài biến thành loạt mũi tên hắc ám bắn dồn lượt vào 1 địch. | `TrackType: SFX, sacrificial cards crackling into dark arrows volleying forward and slamming consecutive curse turns into target, intense SFX, no music, no vocals` |
| `card_ritualAscension` | Nghi Thức: Vũ Hóa Thăng Hoa (Nghi Thức: Thăng Hoa) | P1 · 4s | Tiếng vũ hóa phi thăng rực sáng vừa vô hiệu bom vừa hóa sinh X lá bài mới. | `TrackType: SFX, radiant ascending wing-beat burst neutralizing bomb peril and cascading shimmering celestial new draws downward, uplifting wuxia SFX, no music, no vocals` |
| `card_ritualSoulLink` | Nghi Thức: Liên Kết Tâm Linh (Nghi Thức: Trói Hồn) | P1 · 3s | Tiếng sợi xích linh hồn khóa chặt nhịp tim hai người chung số phận 3 vòng. | `TrackType: SFX, spectral soul chain snapping taut between two players with synchronized eerie pulsing heartbeats and ghost lock chime, dark SFX, no music, no vocals` |
| `card_ritualUltimate` | Nghi Thức: Vạn Pháp Quy Tông (Nghi Thức: Tối Thượng) | P1 · 4s | Tiếng vạn pháp cộng hưởng hồi triệu toàn bộ lá Nghi Thức từ cõi bỏ về tay. | `TrackType: SFX, ultimate grand harmonic vortex pulling scattered ritual scrolls soaring back from discard pile in resonant golden chord, epic SFX, no music, no vocals` |
| `card_ritualSecretArt` | Nghi Thức: Truyền Thừa Tuyệt Học (Nghi Thức: Tuyệt Học) | P2 · 3s | Tiếng mở bí kíp võ công cổ trao đổi bài và thu đoạt X lá đối thủ. | `TrackType: SFX, ancient bamboo secret scroll unrolling smoothly while twin energy arcs swap hands and draw power inward, crisp wuxia SFX, no music, no vocals` |

### B12. Sòng Bạc Giang Hồ — gamble (5 lá)

| Mã file | Tên SFX | Ưu tiên / Giây | Mục tiêu đầu ra | Prompt (Stable Audio 3) |
|---|---|---:|---|---|
| `card_gambleBronzeAllIn` | Hào Đổ Thanh Đồng (Tất Tay Bậc Đồng) | P2 · 3s | Tiếng lắc chung xúc xắc đồng đỏ mộc mạc mang hơi hướng sòng bạc giang hồ. | `TrackType: SFX, rustic wooden cup shaking bronze dice and slamming down onto gambling table followed by crisp tense die roll, authentic tabletop foley, no music, no vocals` |
| `card_gambleSilverAllIn` | Hào Đổ Bạch Ngân (Tất Tay Bậc Bạc) | P2 · 3s | Tiếng tung xúc xắc bạc lanh lảnh sang trọng cược lớn ăn Gỡ Bom hoặc mất trắng. | `TrackType: SFX, gleaming silver dice clinking crisply in hand and rolling cleanly across polished slate with shimmering high-stakes ring, clean foley, no music, no vocals` |
| `card_gambleMagicDice` | Âm Dương Định Mệnh (Xúc Xắc Ma Pháp) | P2 · 3s | Tiếng viên xúc xắc thái cực xoay lơ lửng phát sáng đoán Tài hay Xỉu. | `TrackType: SFX, enchanted yin-yang die humming mystically while tumbling through air before flashing bright judgment chime on impact, clean SFX, no music, no vocals` |
| `card_gambleDefuseCoin` | Đổ Mệnh Phục Sinh (Thập Tử Nhất Sinh) | P1 · 3s | Tiếng búng đồng xu vàng trên miệng hố nổ quyết định sống hay chết trong gang tấc. | `TrackType: SFX, desperate golden coin flip ringing nervously above sputtering bomb fuse building breathless suspense before crisp catch, dramatic SFX, no music, no vocals` |
| `card_gambleDiceDuel` | Long Tranh Hổ Đấu (Ván Cược Hoàng Kim) | P2 · 3s | Tiếng hai cặp xúc xắc cùng tung đấu tay đôi giành quyền cướp 2 lá. | `TrackType: SFX, rival pairs of heavy bone dice rolled simultaneously across gambling table colliding slightly with decisive metallic bell ping, studio foley, no music, no vocals` |

### B13. Hửng Đông — dawn (7 lá)

| Mã file | Tên SFX | Ưu tiên / Giây | Mục tiêu đầu ra | Prompt (Stable Audio 3) |
|---|---|---:|---|---|
| `card_dawnMorning` | Hửng Đông: Thự Quang Sơ Hiện (Ban Mai) | P1 · 3s | Tiếng ánh dương ban mai ấm áp rọi sáng 5 lá đầu chọn lọc tinh hoa. | `TrackType: SFX, gentle warm sunrise energy glow sweeping brightly across five peeking cards with soft crisp morning jade chimes, clear game SFX, no music, no vocals` |
| `card_dawnClarity` | Hửng Đông: Quang Minh Phổ Chiếu (Sáng Tỏ) | P2 · 2s | Tiếng hào quang bình minh lan tỏa khiến mọi đối thủ tự giác nộp 1 lá. | `TrackType: SFX, radiant daylight wave expanding smoothly outward collecting peaceful crisp card slides from every player, bright clean SFX, no music, no vocals` |
| `card_dawnSunbathe` | Hửng Đông: Triều Dương Hấp Khí (Tắm Nắng) | P2 · 2s | Tiếng hít thở hấp thụ ánh mặt trời nhấc bổng tối đa 3 lá từ chồng bỏ. | `TrackType: SFX, warm solar breath inhalation lifting up to three cards softly out of discard pile with soothing golden chime, clean game SFX, no music, no vocals` |
| `card_dawnSolarPower` | Hửng Đông: Thái Dương Chân Khí (Năng Lượng Mặt Trời) | P1 · 3s | Tiếng chân khí thái dương bùng phát rút an toàn dồn dập cho đủ 10 lá. | `TrackType: SFX, vigorous blazing solar qi surge rapidly showering safe cards into hand followed by two clean drop snaps, energetic SFX, no music, no vocals` |
| `card_dawnShiningLight` | Hửng Đông: Nhật Quang Dẫn Lộ (Ánh Sáng Soi Rọi) | P2 · 2s | Tiếng hai tia nắng dẫn đường kéo song song lá Hửng Đông từ chồng rút và bỏ. | `TrackType: SFX, twin sunlit guidance beams shimmering cleanly and pulling two matching cards smoothly from draw and discard piles, bright SFX, no music, no vocals` |
| `card_dawnScorchedEarth` | Hửng Đông: Liệt Nhật Phần Địa (Đất Cháy) | P1 · 3s | Tiếng tia nắng thiêu hủy tan nát Huyền Cảnh môi trường rồi nhặt 1 lá bỏ. | `TrackType: SFX, scorching sunbeam shattering active environmental field into dry desert heat crackle before snapping one card free, punchy SFX, no music, no vocals` |
| `card_dawnSolarShield` | Hửng Đông: Thái Dương Kim Giáp (Khiên Thái Dương) | P0 · 3s | Tiếng giáp vàng thái dương ghép khóa tỏa vầng hào quang bất tử trọn 1 vòng. | `TrackType: SFX, interlocking golden sun armor plates locking onto warrior with radiant solar halo chime shielding from bombs, heroic game SFX, no music, no vocals` |

### B14. Chạng Vạng — dusk (7 lá)

| Mã file | Tên SFX | Ưu tiên / Giây | Mục tiêu đầu ra | Prompt (Stable Audio 3) |
|---|---|---:|---|---|
| `card_duskBloodMoon` | Chạng Vạng: Huyết Nguyệt Tàn Sát (Trăng Máu) | P0 · 3s | Tiếng trăng máu đỏ ối giáng xung sát thương đốt 2 lá mình và chém 2 lá địch. | `TrackType: SFX, ominous crimson blood moon pulse surging outward with razor crescent slashes slicing two cards away, dark dramatic SFX, no music, no vocals` |
| `card_duskMoonfall` | Chạng Vạng: Lạc Nguyệt Kinh Thiên (Trăng Rơi) | P0 · 4s | Tiếng mặt trăng khổng lồ rơi giáng xuống bàn ép cả bàn gánh +2 lượt. | `TrackType: SFX, colossal lunar meteor whistling down from twilight sky crashing into massive shockwave across whole arena, epic heavy game SFX, no music, no vocals` |
| `card_duskEclipseBlind` | Chạng Vạng: Hắc Nguyệt Mê Tung (Nguyệt Thực) | P1 · 3s | Tiếng nguyệt thực che khuất ánh sáng phủ bóng tối mù toàn bộ đối thủ. | `TrackType: SFX, dark eclipse shadow sweeping silently across sky extinguishing light with eerie low nocturnal wind veil, atmospheric dark SFX, no music, no vocals` |
| `card_duskHazyMoon` | Chạng Vạng: Mông Lung Tàn Nguyệt (Trăng Mờ) | P1 · 3s | Tiếng màn sương trăng mờ lật bày 5 lá đỉnh mời cả bàn lần lượt tuyển chọn. | `TrackType: SFX, misty twilight breeze fanning five silver cards across crescent arc with soft ethereal glass chimes, dreamy mystic SFX, no music, no vocals` |
| `card_duskMoonlightGuide` | Chạng Vạng: Nguyệt Hoa Dẫn Lộ (Ánh Trăng Dẫn Lối) | P2 · 2s | Tiếng ánh trăng mảnh chia phát từng lá bài của 1 địch cho mọi người. | `TrackType: SFX, delicate silver moonlight threads dispersing cards gently around table to every player with crisp taps, clean game SFX, no music, no vocals` |
| `card_duskWaterMoon` | Chạng Vạng: Thủy Trung Lao Nguyệt (Thủy Nguyệt) | P1 · 2s | Tiếng vớt bóng trăng trên mặt nước lặng cướp 1 lá từ mỗi đối thủ. | `TrackType: SFX, tranquil pond splash scooping moonlight reflection upward into multiple swift sneaky card snatches, liquid stealth SFX, no music, no vocals` |
| `card_duskLunarRecall` | Chạng Vạng: Nguyệt Thực Hồi Quang (Hồi Nguyệt) | P2 · 2s | Tiếng ánh trăng hồi quang kéo tối đa 3 lá Chạng Vạng từ chồng bỏ trở lại. | `TrackType: SFX, cool silver lunar beam drawing up to three twilight cards smoothly out of discard shadows with crisp chimes, clean SFX, no music, no vocals` |
