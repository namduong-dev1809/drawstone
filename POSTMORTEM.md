# DRAWSTONE: rút kinh nghiệm sau make.fun "Make Minecraft (with a twist!)"

## Kết quả

| Vòng | Bài | Hạng | Điểm (judge win rate) |
|---|---|---|---|
| Round 2 (29/11) | commit 8808276 | 86 / 723 | 638331 |
| Round 3 (30/11) | commit 0e21fde | 54 / 871 | 649547 |
| Chung kết (1/12) | commit 8a0d7bc | 177 / 1041 | 566771 (khoảng 465786–667756) |

Có thưởng là top 50. Ở chung kết, hạng 50 có 675926 điểm. DRAWSTONE không có thưởng.

Ở chung kết, DRAWSTONE đánh 10 trận: thắng 7, hòa 2, thua 1. Các bài vào chung kết đánh 49–59 trận. Thắng 7/10 mà vẫn ở hạng 177 có lẽ là vì đối thủ trong stage race yếu, và 10 trận cho khoảng tin cậy rất rộng. Tôi chưa đọc hết cách tính điểm nên chưa khẳng định được.

## Judge nói gì

Dữ liệu lấy từ log `judge-heat` công khai của bài này (20 lượt chấm, mỗi cặp chấm 2 lần đổi chỗ A/B).

Điểm mạnh, được nhắc gần như mọi lượt: twist "you build only with the cards you draw" được coi là bẻ luật sâu nhất trong các cặp. Judge thấy rõ vòng mine → draw → build → climb, mục tiêu altitude 120, altar, hearts và màn THE CLIMB ENDS. Tên file trong outline (`deckManager.js`, `cardEffects.js`, `towerGenerator.js`) được dẫn ra làm bằng chứng.

Điểm bị trừ:

1. **Nhìn giống Minecraft.** 4 lượt nói thẳng kiểu "stone/ore look close to Minecraft", trừ ở tiêu chí polish. Đá xám xanh với ore phát sáng bị đọc như đá và kim cương của Minecraft. Đây là lý do của trận thua duy nhất (trước Wickspan) và của cả 2 trận hòa.
2. **Vòng chơi thiếu áp lực.** Các bài thắng mình có đồng hồ, thủy triều dâng, quái hoặc checklist nhiệm vụ. DRAWSTONE là leo tháp không bị gì đuổi: "reads less urgently", "thinner, less to do per run".
3. **Thế giới đơn điệu.** "World reads flatter": toàn bộ là một tháp đá một màu.

Top 10 có chung một kiểu: twist nằm trong luật vật lý của thế giới (khối phải có chỗ đỡ, đảo nghiêng theo tải trọng, nước là một thể tích, đào thì nước dâng), bảng màu riêng hẳn (canyon màu đất, lagoon), và tên bài kèm luôn một câu tóm tắt twist.

## Sai ở đâu

1. **Đọc phần "The judge" quá muộn.** RULES.txt nói judge chỉ xem một tấm ghép ảnh (bìa 768×480 và 3 ảnh nhỏ) cùng một outline code ngắn. Phase 1–5 dồn công sức vào gameplay mà judge không nhìn thấy (click bị mất, pillar, spawn cạnh altar). Đến phase 6 mới làm lại ảnh, và riêng việc đó đã đưa bài từ hạng 86 lên 54. Phải đọc phần này ngay ngày đầu và thiết kế ảnh song song với game.
2. **Không chọn art direction riêng ngay từ đầu.** Chọn đá xám và ore phát sáng là chọn đúng cái judge bị dặn phải trừ điểm. Muốn sửa phải đổi texture và palette của cả game, mà đến cuối thì không còn thời gian.
3. **Không có áp lực thời gian trong vòng chơi.** Rule nhấn "a challenge that builds". Một deadline (tháp sụp dần, bóng tối dâng lên) sẽ hợp với twist bài.
4. **Dừng cải thiện quá sớm.** 39/50 bài top 50 được nộp sau cutoff round 3, nhiều bài nộp vài giờ trước deadline. Hạng ở round 3 không giữ được khi field mạnh lên.
5. **Bài cuối thay bài hạng 54 mà không được playtest.** Commit 8a0d7bc nộp ngày 30/11 lúc 11:54 VN, không qua vòng review và playtest như các bản trước. Blind round thì không đo được nó tốt hơn hay kém hơn, và field ở chung kết khác hẳn nên không kết luận được nó làm tụt hạng. Lẽ ra phải playtest như mọi bản khác, hoặc giữ bài hạng 54 bằng `makefun final`.
6. **Sự cố quy trình làm mất vài giờ:**
   - `chmod 000 ~/.makefun` làm record chết giữa chừng (EACCES), phải `--finish` rồi record lại.
   - Freebuff để lại 3 Chrome headless chạy song song, ăn khoảng 870% CPU, khiến bước chụp ảnh treo.
   - Hết quota free của DeepSeek V4.1 Flash Efficient giữa phiên, phải đổi sang Beam 1.0 và xếp hàng chờ.
   - Hai phiên Freebuff không chạy `makefun init` trước khi viết code, nên check `thinking_fresh` bị skip.
7. **Playtest headless chỉ đạt 6–9 FPS** (SwiftShader). Game kẹp `dt` ở 0.05 nên chạy chậm khoảng 3 lần, và phải viết script chờ theo điều kiện. Cảm giác chơi thật ở 60 FPS chưa ai kiểm tra.

## Lần sau

- Ngày đầu: đọc phần judge và dossier view, rồi phác 4 ảnh trước khi viết game.
- Chọn palette và texture riêng, tránh mọi thứ giống đá, cỏ, ore của Minecraft.
- Twist phải đổi luật của thế giới, và vòng chơi phải có áp lực tăng dần (timer, mối đe dọa).
- Đặt tên bài kèm một câu tóm tắt twist.
- Mỗi phiên agent: chạy `init` trước, commit sau mỗi bước, chỉ chạy một Chrome headless.
- Không đụng `~/.makefun` khi record đang chạy.
- Mọi bản định nộp đều phải review và playtest, kể cả bản cuối.
- Giữ sức cho ngày deadline: field mạnh lên nhiều nhất ở vài giờ cuối.
