# Idea Game: Tỷ Phú Góc Phố & Ngõ Ma

> **Tinh thần cốt lõi:** Lấy cảm hứng từ nhịp chơi vui nhộn, nhanh gọn của **Cờ Tỷ Phú ZingMe** xưa, nhưng nâng cấp đồ họa theo phong cách tabletop sang trọng, bỏ yếu tố pay-to-win và mở rộng thêm chế độ **Ngõ Ma (3D Kinh Dị góc nhìn thứ 1/thứ 3)** kết nối trực tiếp kho vật phẩm với chế độ Cờ Tỷ Phú.

## 1. Tổng quan 2 chế độ chơi

| Chế độ | Thể loại & Góc nhìn | Nhịp chơi & Mục tiêu | 
| ----- | ----- | ----- | 
| **Phố Thị (32 ô)** | Board game 2D tabletop (nền gỗ/nỉ xanh ngọc, xúc xắc chấm nổi 3D) | Tung 1 **xúc xắc** từng lượt để tích lũy chậm và cân não hơn. Thắng bằng phá sản đối thủ, độc chiếm **1 cạnh (6 ô đất)**, **3 cụm màu**, hoặc cao tài sản nhất sau **24 vòng**. | 
| **Ngõ Ma (Kinh Dị)** | Game 3D thời gian thực (Three.js), **đổi tự do góc nhìn thứ 1 (1P) / thứ 3 (3P)** | Lục soát từng địa điểm ma ám để **tìm viên Xúc Xắc Bị Nguyền** rồi tung sang địa điểm mới. Né **Hồn Ma tuần tra**, giữ Tinh Thần > 0 và **tung về tới Ô Đích (Ô 9: Cổng Thoát)** để thoát thân. | 

## 2. Chế độ 1: Phố Thị (32 ô — 1 Xúc Xắc)

### Bàn cờ & Ô đặc biệt

* Bàn cờ vuông **32 ô** (vành 9×9), các cụm phố lấy cảm hứng từ đời sống Việt Nam: *Hẻm Cà Phê, Phố Trà Sữa, Hẻm Bánh Mì, Khu Ăn Vặt, Chợ Đêm, Công Viên, Phố Đi Bộ, Khu Du Lịch, Bến Du Thuyền, Thời Trang, Phố Ánh Đèn, Trung Tâm*.

* **Dùng 1 xúc xắc** (thay vì 2) để vốn không quay về ô Xuất Phát quá nhanh, tăng giá trị của từng bước đi và kỹ năng chỉnh bước.

* Các ô đặc biệt:

  * **Xuất Phát:** Nhận lương qua vòng (cộng thưởng theo Nội tại / Pet).

  * **Đảo Xa (Tù):** Kẹt 2 lượt (thoát sớm khi đổ ra số 6 hoặc dùng Vé Thoát Đảo).

  * **Bến Metro:** Lượt tiếp theo được bay thẳng tới bất kỳ ô nào.

  * **Lễ Hội:** Chọn 1 ô đất của mình để **x2 tiền thuê**.

  * **Mini-game:** Đoán nhanh Đỏ/Đen kiếm vốn lật kèo.

  * **Thuế Phố & Cơ Hội:** Đóng thuế theo % tiền mặt; rút thẻ Cơ Hội (miễn phí, giảm 50%, cúp điện, phạt tiền, tráo sổ đỏ...).

  * **Cặp màu:** Khi mua 2, 3 ô đất cùng màu thì giá khách bước vào nhà sẽ bị gấp đôi. Sở hữu 3 cặp màu sẽ auto win

  * **Khu du lịch:** Các khu du lịch được chèn vào map, sở hữu càng nhiều thì giá thuê tăng gấp đôi

  * **Nhà máy điện:** khách bước vào sẽ phải xoay súc sắc để trả tiền. Có 2 nhà mày. Nếu sở hữu cả 2 nhà máy và 4 khu du lịch sẽ auto win

### Điểm nhấn chiến thuật: Hot Trend / Thời tiết

* Cứ mỗi **4 vòng**, hệ thống kích hoạt ngẫu nhiên 1 sự kiện ảnh hưởng 1 cụm màu trong 2 vòng:

  * **Hot Trend** (*Sốt Cà Phê Muối, Trend Trà Sữa Nướng, Đêm Nhạc Phố Đi Bộ...*): **x2 tiền thuê** và giảm **20% chi phí nâng cấp**.

  * **Thời tiết xấu** (*Mưa Ngập Hẻm...*): giảm **30% tiền thuê**.

## 3. Nhân vật tự chọn, Skill Random & Hệ thống Nhiệm vụ

* **Tách riêng Nhân vật và Kỹ năng:** Người chơi tự do chọn nhân vật mình thích (*Bé Sài Gòn, Nàng Phố Đêm, Chú Trà Đá, Thợ Săn Ngõ*), không bị khóa cứng bộ skill theo nhân vật.

* **Quay Skill Ngẫu Nhiên (Gacha):** Mỗi nhân vật mang **1 Nội tại (Passive)** + **1 Kỹ năng Chủ động (Active)** quay ngẫu nhiên bằng **Đá Đổi Skill (🔮)**.

  * *Nhóm Nội tại tiêu biểu:* Mối Ruột Hẻm (-15% mua đất/cấp 1), Mũi Thính Trend (+25% thuê ô Lễ Hội/Hot Trend), Hào Phóng (+35% lương Xuất Phát), Vía Lành (20% miễn phí vào nhà cấp 1–2), Tâm Vững (-30% sát thương Tinh Thần ở Ngõ Ma).

  * *Nhóm Chủ động tiêu biểu:* Chốt Deal Nóng (-50% nâng cấp), Tạo Sóng Trend (ép 1 cụm thành Hot Trend), Bước Nhảy Đêm (+1/+2/+3 bước), Bùa Hộ Mệnh (miễn nhiễm xấu & -50% thuê), Hút Vía Đối Thủ (lấy 150k từ mỗi đối thủ).

* **Bảng Nhiệm Vụ (Cày để tự chọn Skill):** Hoàn thành các nhiệm vụ từ cả 2 chế độ (tung xúc xắc, mua/nâng cấp đất, khám phá Ngõ Ma, thoát hiểm thành công) để nhận **Đá Đổi Skill (🔮)** và **Sổ Kỹ Năng (📘)**.

* **Dùng Sổ Kỹ Năng (📘):** Cho phép người chơi **chủ động chọn đúng 1 Nội tại + 1 Chủ động** mình muốn mà không phụ thuộc may rủi.

### Hệ thống Nâng Cấp Cấp Bậc Nhân Vật (D → C → B → A → R)

* **Khởi đầu:** Mọi người chơi mới đều bắt đầu với nhân vật **cấp D**.

* **Nguyên liệu nâng cấp:**

  * **Thẻ Kinh Nghiệm (EXP Card):** Thu thập qua ván đấu, nhiệm vụ ngày/tuần và phần thưởng thoát khỏi Ngõ Ma.

  * **Thẻ Nhân Vật khác (Phôi):** Dùng thẻ nhân vật trùng hoặc nhân vật phụ khác để hiến tế / đột phá cấp bậc.

* **Lộ trình cấp bậc & phần thưởng sức mạnh:**

| Cấp bậc | Nguyên liệu chính | Skill mở khóa | Tăng tỉ lệ & hiệu quả Skill | 
| ----- | ----- | ----- | ----- | 
| **D** | Cấp khởi đầu | 1 ô Skill cơ bản (Nội tại hoặc Chủ động) | Hiệu ứng gốc (100%) | 
| **C** | Thẻ EXP | **Mở khóa thêm 1 Skill mới** | Tăng nhẹ tỉ lệ kích hoạt & chỉ số (\~+10%) | 
| **B** | Thẻ EXP + Thẻ nhân vật khác | **Mở khóa ô Skill tiếp theo** | Tăng hiệu quả & giảm 1 lượt hồi chiêu ở một số skill (\~+20%) | 
| **A** | Thẻ EXP lớn + Thẻ nhân vật khác | **Mở khóa / nâng bậc Skill hiếm** | Tăng mạnh tỉ lệ kích hoạt & sức mạnh cộng thêm (\~+35%) | 
| **R** | Đột phá tối đa (nhiều Thẻ nhân vật + EXP) | **Mở khóa toàn bộ bộ Skill + hiệu ứng phụ đặc trưng** | Chỉ số & tỉ lệ kích hoạt tối đa (\~+50%) | 

### Hệ thống Sao (1★ → 5★) & Tỉ lệ Thất Bại (Fail)

* **Áp dụng cho mọi cấp bậc:** Mỗi cấp **D, C, B, A, R** đều có **5 mốc sao từ 1★ đến 5★**.

* **Điều kiện đột phá:** Nhân vật cần đạt đủ **5★** ở cấp hiện tại mới có thể đột phá lên **1★ của cấp tiếp theo** (ví dụ: `D 5★ → C 1★`, `C 5★ → B 1★`...).

* **Tỉ lệ thành công & rủi ro khi nâng sao (tham khảo):**

| Mốc nâng | Tỉ lệ thành công | Tỉ lệ thất bại (Fail) | Hiệu ứng khi thành công |
| ----- | ----- | ----- | ----- |
| **1★ → 2★** | 90% | 10% | Tăng nhẹ chỉ số/tỉ lệ skill |
| **2★ → 3★** | 70% | 30% | Tăng hiệu quả nội tại & chủ động |
| **3★ → 4★** | 50% | 50% | Tăng mạnh tỉ lệ kích hoạt skill |
| **4★ → 5★** | 30% | 70% | Đạt đỉnh cấp hiện tại, mở điều kiện đột phá |
| **Đột phá (5★ → 1★ cấp sau)** | 40% | 60% | Lên bậc mới, mở khóa thêm skill mới |

* **Cơ chế khi Fail (giữ cảm giác hồi hộp nhưng không gây ức chế):**

  * Mất nguyên liệu đã dùng (**Thẻ EXP** / **Thẻ Nhân Vật phôi**), nhưng **không bị tụt sao**.

  * Mỗi lần Fail liên tiếp được cộng thêm **điểm may mắn (bảo hiểm pity)** tăng dần tỉ lệ thành công cho lần thử sau (ví dụ +5% đến +10%/lần) để đảm bảo người chơi cày chăm chắc chắn lên được.

  * Có thể dùng thêm **Bùa Bảo Vệ / Thẻ Nhân Vật trùng** để tăng tỉ lệ thành công.

* **Lưu ý cân bằng:** Ở *Phòng Công Bằng*, người chơi vẫn được giữ số lượng Skill hợp lệ hoặc giới hạn cấp độ đồng đều (ví dụ chuẩn hóa về cấp B) để tránh chênh lệch quá lớn giữa người mới và người chơi lâu năm.

## 4. Chế độ 2: Ngõ Ma (Kinh Dị — 3D 1P/3P)

### Vòng lặp gameplay cốt lõi

1. Bắt đầu tại **Ô 0 (Cổng Vào Ngõ Ma)** với góc nhìn **thứ 1** hoặc **thứ 3** (bật/tắt bằng phím `C` hoặc nút trên màn hình).

2. Tự do di chuyển (`WASD`/mũi tên, kéo chuột hoặc `Q/E` xoay camera) lục soát con hẻm 3D tối sương mù để **tìm viên Xúc Xắc Bị Nguyền (đỏ)** đang ẩn trong địa điểm hiện tại.

3. Trong lúc tìm, có thể nhặt thêm vật phẩm rơi rải rác: **Rương Trang Sức**, **Lồng Linh Thú (Pet)** và **Sổ Kỹ Năng Cổ**.

4. Né **Hồn Ma tuần tra** (tiến gần sẽ đuổi theo, chạm trúng mất Tinh Thần / Sanity).

5. Khi tìm thấy Xúc Xắc → mở khóa nút **Tung Xúc Xắc Đi Tiếp**. Đổ ra số nào thì di chuyển bấy nhiêu ô trên **hành trình 10 địa điểm** và **tham quan trực tiếp không gian 3D mới** (đổi màu sương mù, ánh đèn lồng và mô tả riêng):

   * `Ô 0:` Cổng Vào Ngõ Ma

   * `Ô 1:` Miếu Cây Đa

   * `Ô 2:` Nhà Cổ Số 13

   * `Ô 3:` Giếng Làng Sương

   * `Ô 4:` Chợ Âm Phủ

   * `Ô 5:` Xưởng Nhang Cũ

   * `Ô 6:` Đền Chuông Đen

   * `Ô 7:` Rạp Hát Bỏ Hoang

   * `Ô 8:` Bến Đò Mù

   * `Ô 9:` **Cổng Thoát (Ô Đích)**

6. Phải tung về tới **Ô Đích (Ô 9)** mới thoát ra khỏi Ngõ Ma và nhận thưởng **+1 Sổ Kỹ Năng** + **+1 Đá Đổi Skill** (đồng thời mở khóa thành tích nhiệm vụ).

## 5. Kho Trang Sức & Linh Thú (Dùng chung cả 2 map)

* **Trang sức / Bảo bối:**

  * *Sổ Đỏ Mạ Vàng:* Hoàn 10% tiền khi nâng cấp lên Landmark.

  * *Bình Xịt Khóa Cổng:* 35% tỉ lệ chặn Cúp Điện / Phá nhà.

  * *Nhẫn Ngọc Trừ Tà (nhặt ở Ngõ Ma):* Giảm sát thương ma & +15% tiền thuê Phố Thị.

  * *Mặt Dây Huyết Nguyệt (nhặt ở Ngõ Ma):* Giảm 10% thuế & hỗ trợ sinh tồn ở Ngõ Ma.

* **Pet / Linh thú:**

  * *Chó Corgi Mập:* +80k tiền lẻ qua Xuất Phát.

  * *Mèo Đen Phong Thủy:* +100k mỗi khi đối thủ bốc thẻ Cơ Hội xấu.

  * *Hồ Ly Đèn Lồng (nhặt ở Ngõ Ma):* Hồi Tinh Thần định kỳ & +10% lương.

  * *Cú Trắng Bóng Đêm (nhặt ở Ngõ Ma):* Hỗ trợ di chuyển khi đổ số 1.

## 6. Hướng phát triển tiếp theo (Sau bản Demo HTML)

* **Đồ họa & Âm thanh:** Bổ sung mô hình 3D riêng biệt (cây đa, giếng đá, sạp chợ, chuông đồng, con đò) cho từng địa điểm trong Ngõ Ma và âm thanh nền ma mị theo khu vực.

* **Multiplayer Online:** Đồng bộ lượt đi trong Phố Thị và cho nhiều người cùng vào Ngõ Ma (ai tìm được xúc xắc & về Ô Đích trước sẽ thoát sớm và nhận thưởng lớn).

* **Cân bằng & Chống pay-to-win:** Duy trì chế độ *Phòng Công Bằng* (khóa chỉ số cường hóa, chỉ giữ hiệu ứng chiến thuật của trang bị và kỹ năng).

* **Mở rộng nhiệm vụ & mùa giải:** Nhiệm vụ ngày/tuần, sự kiện *Săn Quái Ngõ Ma* theo mùa để cày Sổ Kỹ Năng và skin nhân vật.