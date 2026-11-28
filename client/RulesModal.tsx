import { useState } from 'react';
import { CARD_NAMES } from '../shared/cards.ts';
import { useModalDialog } from './useModalDialog.ts';

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
}

type RulesTab = 'basic' | 'combos' | 'imploding' | 'streaking' | 'barking' | 'zombie' | 'custom';

export function RulesModal({ open, onClose }: RulesModalProps) {
  const [tab, setTab] = useState<RulesTab>('basic');
  const boxRef = useModalDialog(open, onClose);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rules-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={boxRef} className="modal-box" style={{ maxWidth: 700 }} tabIndex={-1}>
        <div className="modal-header">
          <h2 id="rules-modal-title" style={{ margin: 0 }}>
            📖 Luật chơi Mèo Nổ · Võ Lâm
          </h2>
          <button
            type="button"
            className="btn btn-sm"
            aria-label="Đóng luật chơi"
            onClick={onClose}
          >
            Đóng
          </button>
        </div>

        <div className="row-wrap" style={{ marginBottom: 14 }}>
          <button
            type="button"
            className={`btn btn-sm ${tab === 'basic' ? 'btn-primary' : ''}`}
            onClick={() => setTab('basic')}
          >
            Luật cơ bản
          </button>
          <button
            type="button"
            className={`btn btn-sm ${tab === 'combos' ? 'btn-primary' : ''}`}
            onClick={() => setTab('combos')}
          >
            Combo & Không!
          </button>
          <button
            type="button"
            className={`btn btn-sm ${tab === 'imploding' ? 'btn-primary' : ''}`}
            onClick={() => setTab('imploding')}
          >
            Mở rộng Imploding
          </button>
          <button
            type="button"
            className={`btn btn-sm ${tab === 'streaking' ? 'btn-primary' : ''}`}
            onClick={() => setTab('streaking')}
          >
            Streaking
          </button>
          <button
            type="button"
            className={`btn btn-sm ${tab === 'barking' ? 'btn-primary' : ''}`}
            onClick={() => setTab('barking')}
          >
            Barking
          </button>
          <button
            type="button"
            className={`btn btn-sm ${tab === 'zombie' ? 'btn-primary' : ''}`}
            onClick={() => setTab('zombie')}
          >
            Zombie
          </button>
          <button
            type="button"
            className={`btn btn-sm ${tab === 'custom' ? 'btn-primary' : ''}`}
            onClick={() => setTab('custom')}
          >
            ⚔️ Võ Lâm Custom (66)
          </button>
        </div>

        {tab === 'basic' && (
          <div className="rules-body">
            <p>
              <strong>Mục tiêu:</strong> Tránh rút phải{' '}
              <strong>{CARD_NAMES.exploding}</strong> (Mèo Nổ) — cao thủ cuối cùng trụ
              lại sẽ giành chiến thắng!
            </p>
            <ul>
              <li>
                <strong>Chia bài đầu ván:</strong> Mỗi người nhận 4 lá ngẫu nhiên + 1 lá{' '}
                <strong>{CARD_NAMES.defuse}</strong> (Gỡ Bom) — tổng 5 lá trên tay. Trong chồng rút mặc định có{' '}
                <code>số người − 1</code> lá bom (hoặc theo cấu hình phòng).
              </li>
              <li>
                <strong>Trong lượt của bạn:</strong>
                <ul>
                  <li>
                    Chọn lá bài rồi bấm <strong>Đánh bài</strong> (hoặc phím{' '}
                    <code>Enter</code>) tùy thích, hoặc bỏ qua.
                  </li>
                  <li>
                    Kết thúc lượt bằng cách <strong>Rút bài / Rút đan</strong> (hoặc phím{' '}
                    <code>D</code>), trừ khi dùng <em>{CARD_NAMES.skip}</em> (Bỏ Lượt),{' '}
                    <em>{CARD_NAMES.attack}</em> (Tấn Công +2),{' '}
                    <em>{CARD_NAMES.reverse}</em> (Đảo Chiều) hay{' '}
                    <em>{CARD_NAMES.drawBottom}</em> (Rút Đáy).
                  </li>
                </ul>
              </li>
              <li>
                <strong>Nếu rút phải {CARD_NAMES.exploding} (Mèo Nổ):</strong>
                <ul>
                  <li>
                    Có <strong>{CARD_NAMES.defuse}</strong> (Gỡ Bom): tự động tiêu hao 1 lá
                    gỡ, bạn chọn bí mật vị trí (#1 = Đỉnh) để giấu lại bom vào chồng bài.
                  </li>
                  <li>Không có Gỡ Bom: bạn bị nổ tung và loại khỏi ván.</li>
                </ul>
              </li>
            </ul>
          </div>
        )}

        {tab === 'combos' && (
          <div className="rules-body">
            <ul>
              <li>
                <strong>Bộ 2 lá giống nhau:</strong> Chọn 1 đối thủ còn sống và rút ngẫu
                nhiên 1 lá trên tay họ.
              </li>
              <li>
                <strong>Bộ 3 lá giống nhau:</strong> Chọn 1 đối thủ và gọi tên 1 loại lá;
                nếu họ có phải đưa cho bạn 1 lá (không có thì mất bộ vừa đánh).
              </li>
              <li>
                <strong>Bộ 5 lá khác nhau (không gồm bom):</strong> Chọn 5 loại bài bất kỳ khác nhau để lấy ngay 1 lá từ chồng bỏ / Giá kiếm (trừ bom) về tay mình.
              </li>
              <li>
                <strong>Khung chờ {CARD_NAMES.nope} — Chặn Chiêu (5 giây):</strong>
                <ul>
                  <li>
                    Khi có người đánh lá hành động hoặc combo, cả bàn có 5 giây để bấm{' '}
                    <strong>Đánh {CARD_NAMES.nope}</strong> (hoặc phím <code>N</code>) chặn
                    lại.
                  </li>
                  <li>
                    Mỗi lần chặn chồng lên, đồng hồ chạy lại từ đầu. Số lần chặn là{' '}
                    <strong>lẻ</strong> → chiêu bị hủy; <strong>chẵn</strong> → chiêu vẫn
                    thực hiện.
                  </li>
                  <li>
                    Lưu ý: <em>{CARD_NAMES.nope}</em> không chặn được{' '}
                    <em>{CARD_NAMES.exploding}</em>, <em>{CARD_NAMES.imploding}</em> hay{' '}
                    <em>{CARD_NAMES.defuse}</em>.
                  </li>
                </ul>
              </li>
            </ul>
          </div>
        )}

        {tab === 'imploding' && (
          <div className="rules-body">
            <p>
              Khi chủ phòng bật gói <strong>Imploding Kittens</strong>, 9 lá mới được
              trộn vào ván:
            </p>
            <ul>
              <li>
                <strong>{CARD_NAMES.imploding} (Bom Ngửa / Sập Nguồn):</strong> Lần đầu
                rút khi đang úp không nổ — lá bị lật ngửa và bạn nhét lại vào chồng rút.
                Khi đang ngửa trên đỉnh, người rút phải nổ ngay (<strong>Gỡ Bom không cứu
                được!</strong>).
              </li>
              <li>
                <strong>{CARD_NAMES.reverse} (Đảo Chiều):</strong> Đảo chiều vòng chơi
                (xuôi ↔ ngược) và kết thúc 1 lượt không cần rút.
              </li>
              <li>
                <strong>{CARD_NAMES.drawBottom} (Rút Đáy):</strong> Kết thúc lượt bằng
                cách rút lá dưới cùng.
              </li>
              <li>
                <strong>{CARD_NAMES.targetedAttack} (Chỉ Định +2):</strong> Chuyển lượt
                sang 1 người bất kỳ kèm +2 lượt (cộng dồn).
              </li>
              <li>
                <strong>{CARD_NAMES.alterFuture} (Sửa 3 Lá):</strong> Xem bí mật 3 lá trên
                cùng và sắp xếp lại thứ tự của chúng.
              </li>
            </ul>
          </div>
        )}

        {tab === 'streaking' && (
          <div className="rules-body">
            <p>
              Khi chủ phòng bật gói <strong>Streaking Kittens</strong>, thêm 14 lá chiến
              thuật và +1 <strong>{CARD_NAMES.exploding}</strong>:
            </p>
            <ul>
              <li>
                <strong>{CARD_NAMES.streaking} (Giữ 1 Bom):</strong> Giữ bí mật tối đa 1
                lá {CARD_NAMES.exploding} trên tay mà không nổ. Mất lá này hoặc rút thêm
                bom thứ 2 sẽ nổ ngay!
              </li>
              <li>
                <strong>{CARD_NAMES.superSkip} (Bỏ Hết Lượt):</strong> Bỏ qua toàn bộ số
                lượt đang phải đi không cần rút.
              </li>
              <li>
                <strong>{CARD_NAMES.seeFuture5} / {CARD_NAMES.alterFuture5}:</strong> Xem
                (hoặc sắp xếp lại) tới 5 lá trên cùng.
              </li>
              <li>
                <strong>{CARD_NAMES.swapTopBottom} (Đổi Đỉnh Đáy):</strong> Hoán đổi vị trí
                lá trên cùng và dưới cùng.
              </li>
              <li>
                <strong>{CARD_NAMES.catomicBomb} (Gom Bom Đỉnh):</strong> Đưa toàn bộ bom
                lên đầu chồng rút, xáo phần bên dưới rồi hết 1 lượt.
              </li>
              <li>
                <strong>{CARD_NAMES.curseCatButt} (Mù Bài):</strong> Xáo úp tay bài đối
                thủ (không đánh được Chặn Chiêu, chỉ đánh mù từng lá) tới khi họ rút bài.
              </li>
              <li>
                <strong>{CARD_NAMES.garbageCollection} (Trả 1 Lá):</strong> Tất cả người
                chơi còn bài phải bỏ 1 lá vào chồng rút rồi xáo.
              </li>
              <li>
                <strong>{CARD_NAMES.mark} (Lật 1 Lá):</strong> Lật ngửa ngẫu nhiên 1 lá
                trên tay đối thủ cho cả bàn thấy tới khi lá đó được đánh/cướp.
              </li>
            </ul>
          </div>
        )}

        {tab === 'barking' && (
          <div className="rules-body">
            <p>
              Gói <strong>Barking Kittens</strong> bổ sung 6 lá tương tác mạnh:
            </p>
            <ul>
              <li>
                <strong>{CARD_NAMES.towerOfPower} (Khiên 6 Lá):</strong> Không thể bị Chặn
                Chiêu; nhận 6 lá dự trữ hứng thay mọi đòn Xin bài / cướp bài.
              </li>
              <li>
                <strong>{CARD_NAMES.potluck} (Góp Đỉnh):</strong> Mọi người còn sống lần
                lượt đặt 1 lá lên đỉnh chồng rút.
              </li>
              <li>
                <strong>{CARD_NAMES.illTakeThat} (Cướp Lá Rút):</strong> Gắn trước mặt đối
                thủ để cướp lá tiếp theo họ rút (nếu là bom thì bạn tự chịu!).
              </li>
              <li>
                <strong>{CARD_NAMES.shareFuture} (Chia Sẻ 3 Lá):</strong> Sắp xếp 3 lá trên
                cùng rồi cho người kế cùng xem.
              </li>
              <li>
                <strong>{CARD_NAMES.bury} (Chôn Lá):</strong> Xem lá trên cùng rồi bí mật
                chọn vị trí chôn lại (không dùng khi đang bị Cướp Lá Rút).
              </li>
              <li>
                <strong>{CARD_NAMES.personalAttack} (Tự +3 Lượt):</strong> Tự nhận thêm 3
                lượt liên tiếp.
              </li>
            </ul>
          </div>
        )}

        {tab === 'zombie' && (
          <div className="rules-body">
            <p>
              Khi bật <strong>Zombie Kittens</strong>, người nổ trở thành{' '}
              <em>Xác sống</em> nhưng vẫn dùng được <strong>{CARD_NAMES.nope}</strong> &amp;{' '}
              <strong>{CARD_NAMES.clairvoyance}</strong> và có thể hồi sinh:
            </p>
            <ul>
              <li>
                <strong>{CARD_NAMES.zombieKitten} (Gỡ &amp; Hồi Sinh):</strong> Gỡ bom và
                bắt buộc chọn hồi sinh 1 người đã chết quay lại ván.
              </li>
              <li>
                <strong>{CARD_NAMES.feedTheDead} (Nuôi Xác Sống):</strong> Chọn 1 người đã
                chết; mọi người còn sống phải đưa họ 1 lá bài.
              </li>
              <li>
                <strong>{CARD_NAMES.clone} (Sao Chép):</strong> Sao chép hiệu ứng của lá
                hành động vừa nằm trên đỉnh chồng bỏ / Giá kiếm.
              </li>
              <li>
                <strong>{CARD_NAMES.digDeeper} (Chọn Lá 1/2):</strong> Xem lá trên cùng:
                giữ để hết lượt hoặc bỏ qua để rút bắt buộc lá thứ 2.
              </li>
              <li>
                <strong>{CARD_NAMES.graveRobber} (Trả Bài Chết):</strong> Mọi người đã chết
                còn bài phải bỏ 1 lá vào chồng rút rồi xáo.
              </li>
              <li>
                <strong>{CARD_NAMES.attackDead} (Tấn Công Xác):</strong> Người kế chịu số
                lượt bằng 3 × số người đã chết (tối thiểu 2 lượt).
              </li>
              <li>
                <strong>{CARD_NAMES.clairvoyance} (Nhìn Vị Trí Bom):</strong> Đánh bất cứ
                lúc nào lúc đối thủ đang gỡ bom để nhìn lén vị trí họ vừa nhét bom.
              </li>
            </ul>
          </div>
        )}

        {tab === 'custom' && (
          <div className="rules-body">
            <p>
              Nhóm <strong>Võ Lâm Custom</strong> bổ sung <strong>81 loại lá mới</strong> (86 lá) được tách thành <strong>9 gói bật/tắt độc lập</strong> (<em>Võ Lâm Custom</em>, <em>Bẫy Rút</em>, <em>Tuyệt Cảnh</em>, <em>Tàn Thủ</em>, <em>Nghi Thức</em>, <em>Đỏ Đen</em>, <em>Môi Trường</em>, <em>Hửng Đông</em>, <em>Chạng Vạng</em>), luôn giữ bẫy &amp; bom khỏi tay chia đầu ván:
            </p>
            <ul>
              <li>
                <strong>🏯 9 Trận Pháp Môi Trường (Ô đơn dùng chung):</strong> Khi đánh 1 lá Trận Pháp mới, Trận Pháp cũ tự động vào chồng bỏ và thay thế ngay:
                <ul>
                  <li><em>{CARD_NAMES.envTripleDraw}:</em> Cuối mỗi lượt rút bài phải rút liên tiếp 3 lá (dừng nếu trúng bom).</li>
                  <li><em>{CARD_NAMES.envBottomDraw}:</em> Đảo chiều rút — mọi thao tác rút thường lấy từ đáy chồng rút.</li>
                  <li><em>{CARD_NAMES.envOpenTop}:</em> Lá trên cùng chồng rút luôn lật ngửa công khai cho cả bàn thấy.</li>
                  <li><em>{CARD_NAMES.envSilentValley}:</em> Cấm mọi lá <em>Không!</em>/Phản ứng và mỗi lượt chỉ đánh tối đa 1 lá hành động.</li>
                  <li><em>{CARD_NAMES.envFrozenSanctum}:</em> Cấm toàn bộ hành động xin bài và cướp bài giữa người chơi.</li>
                  <li><em>{CARD_NAMES.envHandLimit}:</em> Cuối lượt, ai giữ quá 5 lá phải tự chọn vứt bớt về đúng 5 lá.</li>
                  <li><em>{CARD_NAMES.envShuffleOnDraw}:</em> Ngay sau mỗi lần rút bài, chồng rút tự xáo trộn lại.</li>
                  <li><em>{CARD_NAMES.envDiscardTax}:</em> Đánh lá hành động chủ động phải nộp thêm 1 lá thuế (miễn cho Gỡ Bom, Phản ứng, Nghi Thức &amp; Môi trường).</li>
                  <li><em>{CARD_NAMES.envEndlessDungeon}:</em> Đầu mỗi lượt tung xúc xắc (1–6): 1–3 đánh bài bình thường; 4–6 bị khóa bài hành động chủ động, chỉ được rút bài.</li>
                </ul>
              </li>
              <li>
                <strong>☠️ Bẫy Tự Kích &amp; Tuyệt Kỹ Mới:</strong> <em>{CARD_NAMES.megaBomb}</em> (cả bàn bỏ Gỡ Bom hoặc nổ); <em>{CARD_NAMES.qiDispersion}</em> (mất 2 lá); <em>{CARD_NAMES.exposedHand}</em> (lộ tay 2 vòng); <em>{CARD_NAMES.choiceTrap}</em> (chọn bỏ Gỡ Bom hoặc hết bài); <em>{CARD_NAMES.trapSwapPoorest}</em> (đổi sạch tay với người ít bài nhất); <em>{CARD_NAMES.trapMutualWipe}</em> (hủy tay bản thân &amp; 1 địch ngẫu nhiên); <em>{CARD_NAMES.massRevive}</em> (hồi sinh toàn bộ); <em>{CARD_NAMES.randomAttack}</em> (+2 ngẫu nhiên); <em>{CARD_NAMES.birthdayGift}</em> (lật đỉnh thu mọi bản sao); <em>{CARD_NAMES.rpsAllIn}</em> (quyết đấu Kéo–Búa–Bao cược sạch tay).
              </li>
              <li>
                <strong>🕯️ 11 Hệ Nghi Thức (Luật chung: hiến tế toàn bộ lá không phải Nghi Thức trên tay; nếu chỉ còn Nghi Thức vẫn đánh được không cần hiến tế):</strong> Kích hoạt sẽ hủy toàn bộ các lá không phải Nghi Thức trên tay (hoặc kích hoạt trực tiếp nếu trên tay chỉ có Nghi Thức). Gồm <em>{CARD_NAMES.ritualSupremeOrder}</em> (5 lượt miễn tử), <em>{CARD_NAMES.ritualEqualizeCurse}</em> (cả bàn bỏ bài ngang bằng bạn), <em>{CARD_NAMES.ritualForbiddenSeal}</em> (cấm vĩnh viễn 1 loại bài), <em>{CARD_NAMES.ritualTribute}</em> (soi tay cướp từng người, tối đa 1 Gỡ Bom), <em>{CARD_NAMES.ritualSoulPurge}</em> (gom sạch bài người chết), <em>{CARD_NAMES.ritualUndeadShield}</em> (hồi sinh Tử Sĩ thế mạng), <em>{CARD_NAMES.ritualDecay}</em> (dồn +X lượt theo số lá hiến tế, tối thiểu +1), <em>{CARD_NAMES.ritualAscension}</em> (đốt tay gỡ bom &amp; rút lại X lá an toàn), <em>{CARD_NAMES.ritualSoulLink}</em> (liên kết sinh tử 2 người 3 vòng), <em>{CARD_NAMES.ritualUltimate}</em> (thu hồi mọi Nghi Thức từ chồng bỏ), và <em>{CARD_NAMES.ritualSecretArt}</em> (hiến tế X ≥ 1 lá thường, trao chính lá này cho 1 địch &amp; cướp tối đa X lá ngẫu nhiên).
              </li>
              <li>
                <strong>🌅 7 Hửng Đông (Chỉ đánh làm lá đầu tiên trong lượt):</strong> Mở đầu nhịp độ bằng <em>{CARD_NAMES.dawnMorning}</em> (xem 5 lá đầu chồng rút, lấy 1–3 lá tùy ý), <em>{CARD_NAMES.dawnClarity}</em> (mọi đối thủ còn sống có bài tự chọn 1 lá đưa cho bạn), <em>{CARD_NAMES.dawnSunbathe}</em> (chọn bốc tối đa 3 lá bất kỳ từ chồng bỏ), <em>{CARD_NAMES.dawnSolarPower}</em> (rút an toàn đủ 10 lá, bỏ qua Bom/Bẫy rồi tự chọn bỏ 2 lá), <em>{CARD_NAMES.dawnShiningLight}</em> (lấy 1 lá Hửng Đông từ chồng rút &amp; 1 lá từ chồng bỏ), <em>{CARD_NAMES.dawnScorchedEarth}</em> (phá môi trường hiện tại, chọn bốc 1 môi trường khác từ chồng bỏ), và <em>{CARD_NAMES.dawnSolarShield}</em> (miễn nhiễm nổ bom trong vòng này tới đầu lượt kế).
              </li>
              <li>
                <strong>🌙 7 Chạng Vạng (Chỉ đánh sau khi đã đánh ít nhất 1 lá trong lượt):</strong> Bùng nổ cuối chuỗi bằng <em>{CARD_NAMES.duskBloodMoon}</em> (tự chọn hủy 2 lá; mọi địch mất ngẫu nhiên tối đa 2 lá), <em>{CARD_NAMES.duskMoonfall}</em> (qua lượt và dồn +2 lượt lên mọi đối thủ), <em>{CARD_NAMES.duskEclipseBlind}</em> (gây mù toàn bộ người chơi khác), <em>{CARD_NAMES.duskHazyMoon}</em> (lật 5 lá đỉnh, cả bàn lần lượt chọn 1 lá), <em>{CARD_NAMES.duskMoonlightGuide}</em> (1 địch lộ toàn bộ tay và nộp mỗi người khác 1 lá), <em>{CARD_NAMES.duskWaterMoon}</em> (cướp ngẫu nhiên 1 lá của mọi địch), và <em>{CARD_NAMES.duskLunarRecall}</em> (chọn bốc tối đa 3 lá Chạng Vạng từ chồng bỏ).
              </li>
              <li>
                <strong>🎲 5 Hệ Đỏ Đen (Không! chỉ chặn trước khi tung xúc xắc/đồng xu):</strong> <em>{CARD_NAMES.gambleBronzeAllIn}</em> (tung 4–6 x2 bài chức năng, 1–3 mất trắng), <em>{CARD_NAMES.gambleSilverAllIn}</em> (cược ≥2 lá, 5–6 nhận Gỡ Bom + x2 bài, 1–4 mất trắng +1 lượt), <em>{CARD_NAMES.gambleMagicDice}</em> (chọn Tài/Xỉu đẩy +2 lượt hoặc mất 1 lá +1 lượt), <em>{CARD_NAMES.gambleDefuseCoin}</em> (đồng xu 50/50 cứu mạng khi trúng bom), <em>{CARD_NAMES.gambleDiceDuel}</em> (2 người so xúc xắc cướp 2 lá hoặc hòa cùng rút 1).
              </li>
              <li>
                <strong>🔥 5 Hệ Tuyệt Cảnh (Điều kiện: Trên tay KHÔNG CÓ Gỡ Bom):</strong> Mở khóa các chiêu cực mạnh như <em>{CARD_NAMES.noDefuseNope}</em> (khóa Không thường), <em>{CARD_NAMES.noDefuseSteal}</em> (cướp 2 lá), <em>{CARD_NAMES.noDefuseAttack}</em> (tự rút 1–5 lá), <em>{CARD_NAMES.noDefuseFuture}</em> (soi 5 &amp; hủy 2), <em>{CARD_NAMES.noDefuseRescue}</em> (mượn Gỡ Bom từ đối thủ khi nổ).
              </li>
              <li>
                <strong>⚡ 5 Hệ Tàn Thủ (Điều kiện: Trên tay ÍT HƠN 4 LÁ):</strong> <em>{CARD_NAMES.lowHandNope}</em> (Nope++ tối thượng phá được cả pha Gỡ Bom!), <em>{CARD_NAMES.lowHandAttack}</em> (rút an toàn bằng người nhiều bài nhất), <em>{CARD_NAMES.lowHandFuture}</em> (soi vị trí mọi bom), <em>{CARD_NAMES.lowHandSkip}</em> (đốt hết bài bỏ lượt bảo lưu), <em>{CARD_NAMES.lowHandDefuse}</em> (gỡ bom &amp; hồi 4 lá an toàn).
              </li>
              <li>
                <strong>⚔️ Tuyệt Kỹ Giang Hồ Nổi Bật:</strong> <em>{CARD_NAMES.heavenlyInferno}</em> (đốt nửa số lá an toàn trong chồng rút), <em>{CARD_NAMES.reflect}</em> (phản đòn nhắm trực tiếp ngược lại), <em>{CARD_NAMES.freeze}</em> (đóng băng bỏ qua lượt kế của đối thủ), <em>{CARD_NAMES.buryAllDefuses}</em> (thu toàn bộ Gỡ Bom cả bàn xáo lại vào chồng rút), <em>{CARD_NAMES.lootCorpse}</em> (cướp bài người vừa nổ), <em>{CARD_NAMES.counterSteal}</em> (trộm lại 2 lá ngay khi vừa bị cướp).
              </li>
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
