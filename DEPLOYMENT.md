# Deploy CardNest lên Vercel + Neon

Hướng dẫn đưa app từ local lên production, dùng **Neon** (PostgreSQL serverless) làm database và **Vercel** để host.

## 1. Tạo database trên Neon

1. Vào [neon.tech](https://neon.tech), tạo tài khoản (free tier là đủ dùng) và tạo một **Project** mới (region nên chọn gần Việt Nam nhất, ví dụ Singapore).
2. Vào tab **Connection Details** của project, lấy **2 connection string**:
   - **Pooled connection** (host có dạng `...-pooler.<region>.aws.neon.tech`) → dùng cho `DATABASE_URL`.
   - **Direct connection** (host không có `-pooler`) → dùng cho `DIRECT_URL`.
3. Thêm `?sslmode=require` vào cuối cả hai, và thêm `&pgbouncer=true` riêng cho `DATABASE_URL` (vì pooler của Neon chạy PgBouncer ở chế độ transaction — Prisma cần biết để không dùng prepared statements sai cách). Ví dụ:

   ```
   DATABASE_URL="postgresql://<user>:<password>@<project>-pooler.<region>.aws.neon.tech/<db>?sslmode=require&pgbouncer=true"
   DIRECT_URL="postgresql://<user>:<password>@<project>.<region>.aws.neon.tech/<db>?sslmode=require"
   ```

Repo đã cấu hình sẵn `directUrl` trong `prisma/schema.prisma` để dùng đúng 2 biến này — không cần sửa code.

## 2. Import repo vào Vercel

1. Vào [vercel.com/new](https://vercel.com/new), chọn **Import Git Repository** → chọn repo `Vinhky9999/CNquanly`.
2. Framework Preset: Vercel tự nhận diện **Next.js**, không cần chỉnh Build Command / Output Directory thủ công (repo đã có sẵn script `vercel-build` — Vercel sẽ tự ưu tiên chạy script này thay vì `build`).
3. Ở bước **Environment Variables**, thêm đầy đủ:

   | Key | Giá trị |
   |---|---|
   | `DATABASE_URL` | Pooled connection string từ Neon (bước 1) |
   | `DIRECT_URL` | Direct connection string từ Neon (bước 1) |
   | `SESSION_SECRET` | Chuỗi ngẫu nhiên ≥ 32 ký tự (tạo bằng `openssl rand -hex 32` hoặc bất kỳ password generator nào) |
   | `SEED_ADMIN_USERNAME` | Tên đăng nhập admin, ví dụ `admin` |
   | `SEED_ADMIN_PASSWORD` | Mật khẩu admin ban đầu (chỉ dùng để seed 1 lần, xem bước 4) |

4. Bấm **Deploy**. Vercel sẽ chạy `vercel-build` = `prisma generate && prisma migrate deploy && next build` — tự động áp toàn bộ migration lên database Neon rồi build app. Lần deploy đầu sẽ tạo sẵn schema, nhưng **chưa có tài khoản admin** (khác với `migrate dev` ở local, `migrate deploy` không tự chạy seed).

## 3. Tạo tài khoản admin trên database Neon (chỉ làm 1 lần)

Từ máy local, trỏ tạm `DATABASE_URL`/`DIRECT_URL` sang Neon rồi seed:

```bash
# PowerShell — thay bằng connection string thật của bạn
$env:DATABASE_URL="postgresql://<user>:<password>@<project>-pooler.<region>.aws.neon.tech/<db>?sslmode=require&pgbouncer=true"
$env:DIRECT_URL="postgresql://<user>:<password>@<project>.<region>.aws.neon.tech/<db>?sslmode=require"
$env:SEED_ADMIN_USERNAME="admin"
$env:SEED_ADMIN_PASSWORD="<mật khẩu bạn muốn>"
npm run db:seed
```

Chạy lại lệnh này bất cứ lúc nào cũng an toàn (dùng `upsert`) — dùng để đổi mật khẩu admin sau này nếu cần.

## 4. Các lần deploy sau

Mỗi lần push code (có thêm migration mới hay không) lên nhánh `main`, Vercel tự build và tự chạy `prisma migrate deploy` lại — migration nào đã áp rồi sẽ được bỏ qua, chỉ migration mới chưa từng chạy mới được áp thêm. Không cần thao tác thủ công gì thêm, trừ khi migration đó có thay đổi lớn (đổi kiểu dữ liệu, xoá cột đang có dữ liệu...) thì nên kiểm tra kỹ trước khi merge vào `main`.

## Lưu ý

- Free tier của Neon có giới hạn số connection đồng thời — pooled connection (`DATABASE_URL`) là bắt buộc cho runtime của Vercel (serverless, có thể chạy hàng chục instance cùng lúc), không dùng direct connection ở đây.
- Domain mặc định Vercel cấp dạng `*.vercel.app` dùng được ngay; muốn gắn domain riêng thì vào Project Settings → Domains.
- `SESSION_SECRET` phải giữ bí mật và **khác** với secret dùng ở local.

## 5. Giá thị trường theo TCGplayer (tự động)

Mỗi sản phẩm (Sealed và thẻ Raw) được tự khớp với sản phẩm tương ứng trên TCGplayer và lấy **Market Price** (USD) quy đổi sang VND theo tỷ giá trực tiếp. Không cần API key.

- Nguồn: tìm kiếm + giá trực tiếp của marketplace TCGplayer; nếu không truy cập được thì dùng bản dump hằng ngày của TCGplayer qua TCGcsv (`tcgcsv.com`).
- Trang Inventory tự khớp và cập nhật giá khi mở và mỗi 5 phút; nút **Cập nhật giá TCGplayer** chạy ngay. Sản phẩm nào khớp chưa chắc chắn sẽ có nhãn "khớp gần đúng, kiểm tra" — mở Sửa để đổi sang đúng sản phẩm hoặc bỏ liên kết và nhập giá tay.
- Chạy khi không ai mở app: `vercel.json` có cron hằng ngày gọi `/api/market-prices/refresh`. Cần đặt biến môi trường **`CRON_SECRET`** (chuỗi ngẫu nhiên) trên Vercel — Vercel tự gửi nó trong header `Authorization: Bearer …`. Gói Hobby chỉ cho cron tối đa 1 lần/ngày.
- Tuỳ chọn: `USD_VND_RATE` (mặc định 25000) là tỷ giá dự phòng khi không lấy được tỷ giá trực tiếp.
- Trang Inventory chạy server action tối đa 60 giây (`maxDuration`) để khớp một lượt nhiều sản phẩm.
- Mọi giá TCGplayer là giá **thị trường United States (USD)** — Market Price từ các giao dịch gần đây tại Mỹ (hoặc trung vị tin đang bán khi chưa có giao dịch), quy đổi VND chỉ để hiển thị. Vùng được cố định ở `TCG_MARKET` trong `src/lib/tcgplayer/constants.ts` và giao diện có nhãn "US Market".
- Cách khớp: Sealed khớp theo tên set + loại box (sửa được lỗi gõ như "Bunlde", hiểu "Special/Premium Collection" là loại đặc biệt, và số thứ tự set như `Riftbound - 02 - ...` = set thứ 2). Thẻ lẻ khớp theo **mã set + số thẻ + bản in** (ví dụ `OP05` + `119` + `Manga`, hay `Treasure cup`, `Serial`, `SP`) nên tên viết tắt như "Luffy" vẫn ra đúng `Monkey.D.Luffy`.
- Khi bộ khớp được nâng cấp (hằng số `MATCHER_VERSION` trong `src/lib/tcgplayer/constants.ts`), những sản phẩm trước đó chưa khớp được sẽ **tự khớp lại ngay** ở lần mở trang Inventory đầu tiên sau khi deploy — không cần bấm gì. Migration thêm cột `priceMatcherVersion` được `vercel-build` tự áp.
- Thẻ chưa ai mua gần đây (không có Market Price) dùng **trung vị giá các tin đang bán** và hiện nhãn "giá niêm yết, chưa có giao dịch". Thẻ đúng sản phẩm nhưng TCGplayer chưa có giá nào (ví dụ giải thưởng Treasure Cup hiếm) vẫn được liên kết, hiện "Chưa có giá" và tự có giá khi TCGplayer có.
- Thẻ **graded (slab PSA/BGS...)** không được tự định giá vì TCGplayer không bán/định giá slab: nhập giá tay ở mục Sửa.

## 6. Tin Nhắn Page (Facebook Messenger)

Trang **Tin Nhắn Page** gom hội thoại của Fanpage vào web quản lý, kèm thanh tra cứu kho để gửi thông tin thẻ / báo giá cho khách.

1. Trong [Meta for Developers] tạo App (loại Business), thêm sản phẩm **Messenger**, liên kết Fanpage và lấy **Page Access Token**.
2. Mở trang Tin Nhắn Page → **Kết nối Page**: dán Page Access Token và App Secret (hệ thống kiểm tra token và tự điền Page ID).
3. Ở mục Webhooks của Meta: dán **Callback URL** (`https://<domain>/api/messenger/webhook`) và **Verify Token** hiển thị trong hộp thoại, đăng ký trường `messages` cho Page. Callback URL phải là https công khai (bản Vercel); khi chạy máy local cần tunnel.
4. Webhook chỉ nhận tin có chữ ký `X-Hub-Signature-256` hợp lệ (cần App Secret). Tin nhắn mới hiện sau tối đa vài giây (danh sách tự làm mới).
5. Tuỳ chọn: đặt `FB_PAGE_ACCESS_TOKEN` / `FB_APP_SECRET` trong biến môi trường Vercel để không lưu token trong database (biến môi trường được ưu tiên).
6. Meta chỉ cho trả lời trong 24 giờ kể từ tin nhắn gần nhất của khách; ngoài khung đó tin sẽ hiện "gửi lỗi".

Báo giá chỉ dùng giá thị trường hoặc giá bạn nhập; **giá vốn không bao giờ được đưa vào tin nhắn hay API tra cứu**.

**Cách đơn giản, không cần tạo App Meta:** không kết nối Page, chỉ mở Tin Nhắn Page → ô **Tra cứu kho**, tìm SKU/tên thẻ rồi bấm **Sao chép báo giá** (hoặc **Sao chép thông tin**) và dán vào Messenger / Zalo / Meta Business Suite. Dùng được ngay trên điện thoại.

### Cách nhanh: nút "Kết nối với Facebook"

Tạo App Meta một lần, sau đó CardNest tự lấy token và tự đăng ký webhook:

1. developers.facebook.com → **Create App** → loại **Business**.
2. Thêm sản phẩm **Messenger** và **Facebook Login**.
3. **Facebook Login → Settings → Valid OAuth Redirect URIs**: dán URI hiển thị ở Bước 1 trong hộp thoại Kết nối Page (`https://<domain>/api/messenger/oauth/callback`) → Save.
4. **App settings → Basic**: copy **App ID** và **App Secret**, dán vào Bước 1 của CardNest → Lưu.
5. Bấm **Kết nối với Facebook**, đăng nhập, chọn Page (nếu quản lý nhiều Page thì chọn trong CardNest). Hệ thống lưu Page Access Token và tự đăng ký webhook (`messages`, `message_echoes`).
6. Cần domain https công khai (bản Vercel). Khi App ở chế độ Development, chỉ tài khoản có vai trò trong App mới đăng nhập/nhắn được; chuyển App sang **Live** để khách thật nhắn vào.

### Không có Facebook Login? Dùng Cách B (dán Page Access Token)

1. Nhập App ID / App Secret ở Bước 1 của hộp thoại Kết nối Page.
2. Lấy Page Access Token: trong use case Messenger → **Tùy chỉnh** → **Cài đặt API Messenger** → **Tạo mã truy cập** cho Fanpage (hoặc dùng Graph API Explorer: lấy User token với quyền `pages_show_list`, `pages_messaging`, `pages_manage_metadata`, rồi gọi `me/accounts`).
3. Dán token vào Cách B → **Lưu token & bật nhận tin nhắn**: hệ thống kiểm tra token, đăng ký Page và tự đăng ký webhook bằng App ID / Secret.

### Đồng bộ lịch sử tin nhắn

Sau khi kết nối Page, bấm **Đồng bộ lịch sử** ở trang Tin Nhắn Page để tải các hội thoại cũ của Page về web (mỗi lượt vài hội thoại, tối đa 500 tin gần nhất mỗi hội thoại). Chạy lại bất cứ lúc nào cũng an toàn: tin đã có sẽ không bị trùng, và tin mới tiếp tục về tự động qua webhook. Cần token có quyền `pages_messaging` (use case "Tương tác với khách hàng trên Messenger").

### Hồ sơ khách (CRM) và mẫu tin nhắn nhanh

- Danh sách hội thoại có nhãn phân loại (VIP, Collector, Khách mua lẻ, Trader, Tiềm Năng), nhãn tự động "💎 Khách Chấm Điểm" (khớp tên khách với đơn chấm điểm) và bộ lọc Tất cả / Chưa đọc / Khách VIP / Đơn Chấm Điểm.
- Cột phải có 2 tab: **Hồ Sơ Khách** (đổi nhãn, ghi chú riêng, liên kết với khách trong module Khách hàng để xem tổng chi tiêu, số đơn, đơn gần đây và mã vận đơn) và **Tra Cứu Kho** (giá vốn chỉ chủ shop thấy, giá thị trường US; "Gửi báo giá vào Chat" chèn tên + giá + ảnh vào khung soạn để bạn xem lại rồi mới gửi).
- Chip trả lời nhanh trên ô soạn tin: bấm "Sửa mẫu" để điền thông tin thật (số tài khoản, địa chỉ, bảng giá). Biến dùng được: `{{ten_khach}}`, `{{ma_van_don}}`, `{{don_vi_van_chuyen}}` (lấy từ đơn giao hàng gần nhất của khách đã liên kết).

### Tự ghi nhận thanh toán từ thẻ "Đã xác nhận khoản thanh toán"

Khi Messenger gửi thẻ xác nhận thanh toán vào hội thoại, hệ thống tự tạo đơn, cộng "Tổng chi tiêu" / "Số đơn mua" của khách và ghi một khoản Thu vào Dòng tiền (đơn gắn nhãn "Tự động từ Messenger").

- Số tiền được lấy từ thẻ hoặc từ tin nhắn của khách ("ck 3tr5", "3.500.000"). Nếu không có số tiền rõ ràng, hệ thống **không ghi gì** và khung chat hiện banner để bạn xác nhận một lần.
- Tuỳ chọn: đặt biến môi trường `ANTHROPIC_API_KEY` trên Vercel để hệ thống đọc số tiền từ **ảnh biên lai** khách gửi (ảnh được gửi tới Anthropic API; không đặt khoá thì không có gì rời khỏi server). Có thể đổi mô hình bằng `RECEIPT_OCR_MODEL`.
- Chỉ tin nhắn mới (webhook) được tự ghi; "Đồng bộ lịch sử" không tự tạo đơn cho các tin cũ.

### Gói chấm điểm (bảng giá theo hãng)

Nút **Gói chấm** ở trang Chấm điểm mở bảng giá các gói của từng hãng, tính cho 1 thẻ: thời gian dự kiến (tháng), giá USD, **giá gốc** (trả hãng) và **giá chấm** (Giá dịch vụ thu của khách); lãi / thẻ tự tính. Sửa, thêm, xoá được; trùng hãng + gói (không phân biệt hoa thường) bị từ chối. Nhập giá USD sẽ tự tính giá gốc theo 26.000 ₫/USD (sửa được).

- Khi tạo đơn, chọn hãng + gói thì **Giá gốc** và **Giá dịch vụ** của thẻ được tự điền (vẫn sửa tay được). Đơn đã tạo giữ giá riêng của nó: sửa bảng gói không đổi đơn cũ.
- Migration `20261119090000_grading_packages` tạo bảng `GradingPackage` và **nạp sẵn 7 gói** (PSA: Value, Standard, Priority, Express, Super Express; BGS: Express, Priority). Câu lệnh `INSERT … ON CONFLICT DO NOTHING` nên chạy lại không ghi đè gói bạn đã sửa. Khi deploy, 7 dòng này sẽ được thêm vào cơ sở dữ liệu production.

## 7. Trợ Lý AI quản lý

Trang **Trợ lý AI** (thanh bên) và nút tròn ở góc phải màn hình cho phép hỏi nhanh bằng tiếng Việt: tồn kho / giá vốn WACC / giá thị trường, doanh thu và lợi nhuận theo ngày – tuần – tháng, tiền mặt, tổng giá trị danh mục, công nợ phải thu / phải trả, lịch sử mua của khách, đơn chấm điểm và giao dịch gần đây. Trợ lý **chỉ đọc** dữ liệu, không tạo hay sửa giao dịch.

- **Không đặt khoá**: chạy "chế độ cơ bản" (nhận diện theo từ khoá), không gửi dữ liệu ra khỏi server.
- **Đặt `ANTHROPIC_API_KEY`** (Vercel và `.env`): dùng Claude với công cụ tra cứu. Mô hình mặc định `claude-opus-5-5`, đổi bằng `AI_CHAT_MODEL`; độ "suy nghĩ" đặt bằng `AI_CHAT_EFFORT` (`low`/`medium`/`high`/`xhigh`/`max`). Mỗi câu hỏi gửi cho Anthropic một ảnh chụp số liệu tổng hợp của cửa hàng và kết quả các lần tra cứu (tên khách, số tiền, tồn kho); tin nhắn Messenger của khách không bao giờ được gửi.
- Nếu Claude không gọi được (sai khoá, hết hạn mức, mất mạng) trợ lý tự trả lời bằng chế độ cơ bản và báo lý do.
- API `/api/ai/chat` bắt buộc đăng nhập, giới hạn 30 câu hỏi / 5 phút mỗi máy chủ.

### Phân tích tài chính chuyên sâu

Bật nút **Phân tích chuyên sâu** trong khung chat (hoặc bấm một gợi ý: Sức khoẻ tài chính, Kế hoạch 3 tháng tới, Chiến lược tồn kho, Kịch bản xấu, Rủi ro lớn nhất). Trợ lý chạy thêm các công cụ phân tích tính trực tiếp từ dữ liệu thật:

- **Chẩn đoán sức khoẻ shop**: thanh khoản và runway (số tháng tiền mặt đủ dùng), tuổi nợ phải thu / phải trả, mức tập trung vốn và tuổi tồn kho, vòng quay kho, SKU chưa có giá hoặc giá cũ, lãi lỗ tạm tính theo giá US, biên lãi, đơn bán lỗ, mức phụ thuộc vào một khách, tỷ lệ khách quay lại, tỷ trọng bán nợ, xu hướng 12 tháng. Kết quả là danh sách phát hiện xếp theo mức độ (🔴 nghiêm trọng, 🟠 đáng chú ý, 🟡 lưu ý, 🟢 điểm tốt) kèm gợi ý.
- **Mô hình kịch bản (what-if)**: nền là trung bình 3 tháng đủ gần nhất; thử giá thị trường tồn kho, số lượng bán, giá bán, giá nhập, chi phí cố định thêm và xem tiền mặt, runway, tổng giá trị danh mục sau N tháng. Shop có chưa đủ 1 tháng dữ liệu thì mô hình báo rõ là chưa đủ cơ sở.
- **Bối cảnh kinh tế – chính trị – thị trường**: với `ANTHROPIC_API_KEY`, Claude tra cứu web (tỷ giá, thuế và hải quan, tin về thị trường thẻ bài, lịch ra set mới) và trích nguồn ở cuối câu trả lời. Đặt `AI_WEB_SEARCH=off` để tắt. Công cụ web search phải được bật trong tổ chức Anthropic; nếu chưa bật, trợ lý tự chạy lại không dùng web và nói rõ điều đó.
- **Bối cảnh & mục tiêu của shop**: nút sổ tay trong khung chat mở hộp thoại **Bộ nhớ của trợ lý**; tab "Bối cảnh & mục tiêu" lưu mục tiêu, tỷ giá bạn theo dõi, giới hạn vốn… (tối đa 4000 ký tự, bảng `AssistantNote`, migration tự áp dụng khi build). Ghi chú này được thêm vào mọi câu hỏi; phân tích sâu dùng nó để lập kế hoạch sát thực tế.
- Không có khoá, nút này vẫn chạy: trợ lý in báo cáo chẩn đoán và so sánh kịch bản (cơ sở / xấu / tốt) tính từ số liệu nội bộ, nhưng **không** có bối cảnh bên ngoài.
- Phân tích sâu có thể chạy 1–3 phút (nhiều vòng tra cứu + suy nghĩ lâu), nên route `/api/ai/chat` đặt `maxDuration = 300`: cần gói Vercel cho phép hàm chạy lâu (Pro / Fluid compute). Gói Hobby bị giới hạn thấp hơn và có thể cắt giữa chừng. Phân tích sâu giới hạn 5 lần / 10 phút mỗi máy chủ vì tốn nhiều token; độ suy nghĩ chỉnh bằng `AI_DEEP_EFFORT`.
- Đây là phân tích tham khảo dựa trên số liệu của shop và thông tin công khai, **không phải lời khuyên đầu tư hay tài chính chuyên nghiệp**; trợ lý nêu rõ giả định và mức độ chắc chắn.

### Lãi / lỗ dự kiến theo sản phẩm

Hỏi ngắn là đủ, không cần bật chế độ chuyên sâu: “Sản phẩm nào **lãi dự kiến cao nhất**?”, “Top 5 hàng **lỗ dự kiến** nhiều nhất”, “**Pokémon** nào lãi **%** cao nhất?”, “Lãi dự kiến thấp nhất trên mỗi sản phẩm”. Cả chế độ cơ bản lẫn Claude đều dùng cùng một công cụ xếp hạng tính trực tiếp từ kho, nên số liệu giống nhau:

- **Công thức**: lãi dự kiến = giá thị trường TCGplayer US (đã quy VND) − giá vốn bình quân WACC, nhân số lượng tồn. Có thể xếp theo tổng cả lô (mặc định), theo lãi trên 1 sản phẩm hoặc theo % trên giá vốn; lọc theo dòng game, tên / SKU và (với Claude) số lượng tồn tối thiểu; trừ được phí bán dự tính nếu bạn nói rõ ("tính phí sàn 5%").
- Đây là lãi **tạm tính trên giấy**, chưa trừ phí sàn, ship, thuế, và chỉ thành lãi thật khi bán được ở giá đó. Sản phẩm **chưa có giá thị trường** (thẻ lẻ, slab, SKU chưa khớp giá) không nằm trong xếp hạng; số lượng và vốn bị loại được nêu rõ.
- **Cảnh báo độ tin cậy** ngay trên từng dòng: giá chưa cập nhật quá 7 ngày, khớp giá TCGplayer dưới 80% ("xấp xỉ, hãy kiểm tra"), giá niêm yết chưa có giao dịch, giá thị trường lệch quá xa giá vốn. Khi sản phẩm đứng đầu có cảnh báo, trợ lý nêu thêm sản phẩm đứng đầu trong nhóm không có cảnh báo.

### Dạy trợ lý (bộ nhớ "Đã học")

Trợ lý học được những quy tắc bạn đặt ra và nhớ sang các lần hỏi sau. Cách dạy:

- Ngay trong chat: “**Hãy nhớ:** khi tôi hỏi hàng nên bán thì xếp theo % lãi dự kiến, chỉ lấy hàng tồn từ 2 trở lên”, hoặc “**Từ giờ** gọi giá TCGplayer là giá US”. Trợ lý viết lại thành một câu ngắn, lưu và nói lại đã nhớ gì. Lần sau chỉ cần hỏi “hàng nào nên bán?”.
- Hoặc dạy / xem / xoá từng bài trong **Bộ nhớ của trợ lý → tab Đã học** (nút sổ tay). Trong chat có thể nói “quên bài học số 2”. Lưu trong bảng `AssistantLesson` (migration tự áp dụng khi build).
- Giới hạn: tối đa 30 bài, mỗi bài 400 ký tự. Bài học được đánh số và đưa vào mọi câu hỏi, nên đừng dạy những thứ thay đổi liên tục (tồn kho, giá, tiền mặt).
- **An toàn**: trợ lý chỉ lưu hoặc xoá bài học khi tin nhắn mới nhất của chính bạn nói rõ như vậy (“hãy nhớ”, “từ giờ”, “quên …”), việc này được kiểm tra ở máy chủ. Nội dung nằm trong kết quả tra cứu, trang web hay tin nhắn của khách không thể dạy trợ lý. Bài học cũng không thể gỡ các nguyên tắc cố định (chỉ đọc, không bịa số liệu).
- Chế độ cơ bản (không có `ANTHROPIC_API_KEY`) chỉ **lưu lại** các lệnh “Hãy nhớ…”, “Bạn đã học được gì?”, “Quên bài học số N”; việc **áp dụng** quy tắc vào câu trả lời cần Claude.

## 8. Ký gửi eBay Auction & Probstein

Mục **Ký gửi** (thanh bên) quản lý thẻ khách gửi bán đấu giá trên eBay qua Probstein: dán link eBay, hệ thống lấy ảnh và thông tin, theo dõi giá, rồi tính phí Probstein, phí dịch vụ của shop và tiền khách nhận. Mọi số tiền ở module này tính bằng **USD**; module không ghi gì vào Dòng tiền (VND) của shop.

> **Thêm thẻ:** hộp "Thêm thẻ ký gửi" không còn lấy thông tin bằng khoá eBay API. Có hai cách: (1) **Lấy từ trang eBay** bằng dấu trang "Lấy sang CardNest" (thông tin và ảnh tự chuyển sang, xem mục "Không có khoá eBay" bên dưới), hoặc (2) **nhập tay** và tải ảnh lên. Link eBay chỉ là tham chiếu và để chặn nhập trùng Item ID.

### Công thức (không đổi)

- Phí Probstein = tính theo **biểu phí đã cấu hình** (phần trăm và / hoặc phí cố định, có thể có mức tối thiểu; chọn tính theo khoảng giá hoặc lũy tiến).
- Phí dịch vụ của shop (lợi nhuận) = **Giá End × 5%**, tính thẳng trên giá End, không tính trên số còn lại sau phí Probstein. Tỷ lệ 5% sửa được trong từng phiên bản biểu phí.
- Tiền khách nhận = Giá End − Phí Probstein − Phí dịch vụ của shop.
- Tính bằng số nguyên cent, làm tròn từng khoản một lần: phí + tiền khách nhận luôn cộng đúng bằng giá End.

### Biểu phí Probstein (bắt buộc nhập trước khi tính)

- Hệ thống **không có sẵn biểu phí nào** (không tự đặt số). Vào **Ký gửi → Biểu phí Probstein → Tạo phiên bản biểu phí mới** và nhập đúng biểu phí thực tế. Chưa nhập thì phí Probstein và tiền khách nhận hiển thị "Chưa tính được".
- Mỗi lần cập nhật là một **phiên bản mới** (có ngày hiệu lực); các phiên bản cũ được giữ lại. Mỗi thẻ có thể **ghim** một phiên bản, hoặc để "Tự động" (dùng phiên bản đang hiệu lực tại ngày kết thúc đấu giá). Ghi nhận khoản thanh toán đầu tiên cho khách sẽ tự ghim phiên bản đó, để cập nhật biểu phí về sau không đổi số đã trả.
- Biểu phí phải kín khoảng giá: bắt đầu từ $0, các mức nối liền nhau, mức cuối là "trở lên". Có ô tính thử trước khi lưu.

### Lấy dữ liệu từ eBay (API chính thức)

1. Tạo ứng dụng trên developer.ebay.com, lấy **Client ID (App ID)** và **Client Secret (Cert ID)** của bộ khoá **Production**. eBay có thể yêu cầu thêm thủ tục kích hoạt bộ khoá Production (ví dụ khai báo việc xử lý thông báo xoá tài khoản); làm theo hướng dẫn trên trang của eBay.
2. Đặt `EBAY_CLIENT_ID`, `EBAY_CLIENT_SECRET` (và `EBAY_ENV=production`) trong Vercel và `.env`, rồi deploy lại. Hệ thống dùng Browse API (`get_item_by_legacy_id`) với quyền ứng dụng, không cần đăng nhập tài khoản eBay của bạn.
3. Dán link (`ebay.com/itm/…`, kể cả các sàn `.co.uk`, `.de`…) hoặc chỉ Item ID. Link rút gọn (`ebay.us`) không đọc được Item ID: mở link rồi sao chép link đầy đủ.

Những điều cần biết:

- **Chưa có khoá**, hoặc eBay lỗi / hết hạn mức / listing không còn: hệ thống nói rõ lý do và mở sẵn khung **"Đọc từ trang eBay"** (không cần khoá, xem mục ngay bên dưới) cùng nút **Nhập tay** (form + tải ảnh lên), vẫn giữ Item ID để theo dõi sau. Hệ thống không bao giờ điền dữ liệu giả; ô eBay không cung cấp thì để trống (không đoán từ tên sản phẩm).
- **Giới hạn của eBay**: Browse API chỉ trả listing **còn hiệu lực**. Khi đấu giá kết thúc eBay không trả giá cuối nữa, nên thẻ chuyển sang **"Chờ xác nhận kết quả"**, giữ giá cuối mà hệ thống đã theo dõi (gợi ý sẵn trong ô giá End), và **bạn nhập giá End thực tế** rồi bấm "Xác nhận đã bán" (hoặc "Không bán được"). Chỉ khi đó tiền khách nhận mới được chốt và tính vào thống kê. Trước đó các số chỉ là **tạm tính** (in nghiêng, ghi "tạm tính").
- **Tự đặt giá End khi đấu giá kết thúc (không cần khoá, chạy cả khi tắt máy).** Qua giờ kết thúc, thẻ có **giá cuối đã theo dõi bằng USD** và **ít nhất 1 lượt đấu giá** tự được ghi là đã bán với giá End = giá cuối đó, đánh dấu **"giá tự động"**. Đây chưa phải kết quả đã xác nhận (giá cuối theo dõi có thể cũ hơn giá thắng, listing có thể không đạt giá sàn, người mua có thể không trả tiền), nên thẻ vẫn nằm ở "Chờ xác nhận kết quả": hiện số **tạm tính**, **chưa tính vào thống kê** và **chưa ghi nhận thanh toán được** cho tới khi bạn mở thẻ, đối chiếu rồi bấm "Lưu kết quả" (sửa giá nếu khác, hoặc chọn "Không bán được"). Thẻ không có lượt đấu giá, không có giá, giá không phải USD hoặc không có giờ kết thúc thì **không** bị tự đặt, vẫn chờ bạn nhập. Nếu lúc đó bạn đang theo dõi trực tiếp bằng dấu trang và trang eBay đã kết thúc ghi **"Winning bid"** bằng USD, CardNest ghi luôn giá thắng đó làm giá End (lấy từ chính trang eBay) và thay cho giá tự động. Việc đặt giá chạy mỗi khi mở trang Ký gửi hoặc khi có lịch gọi `/api/consignment/cron`.
- Giá eBay không phải USD (ví dụ GBP) không được tự quy đổi: hệ thống cảnh báo và chờ bạn nhập giá End bằng USD.
- Ảnh eBay được tải thêm một bản vào hồ sơ (tối đa 12 ảnh / thẻ, lưu trong database, chỉ tải từ máy chủ ảnh của eBay) nên vẫn xem được khi listing bị gỡ. Ảnh tải lên được thu nhỏ trên trình duyệt trước khi lưu.
- Đã kiểm thử bằng máy chủ eBay giả (đăng nhập, lấy thẻ, lỗi các loại, đấu giá kết thúc); **chưa kiểm thử với khoá eBay thật**.

### Không có khoá eBay: "Đọc từ trang eBay"

Cách này **không cần khoá API**. Máy chủ không thể tự đọc trang eBay chỉ từ một cái link: eBay từ chối truy cập tự động (máy chủ eBay trả lỗi HTTP 403 cho phần mềm không phải trình duyệt của người dùng, `robots.txt` của eBay cấm cả bot AI, và điều khoản eBay cấm công cụ tự động đọc trang). Hệ thống **không** cố vượt qua việc chặn này (không giả trình duyệt, không vượt CAPTCHA). Thay vào đó trang được lấy từ **chính trình duyệt của bạn**, rồi đọc ngay trên máy bạn:

1. Trong "Thêm thẻ ký gửi", dán link và bấm **Mở trang eBay** (hoặc tự mở trang sản phẩm eBay), đợi trang tải xong.
2. Trên trang eBay: bấm dấu trang **"Lấy sang CardNest"** (cài một lần: kéo nút trong khung hướng dẫn lên thanh dấu trang, hiện thanh bằng `Ctrl+Shift+B`). Không cài thì nhấn `Ctrl+U`, `Ctrl+A`, `Ctrl+C` (xem mã nguồn trang, chọn hết, sao chép).
3. Quay lại CardNest nhấn `Ctrl+V` (hoặc nút "Dán từ clipboard"). Form được điền: tên, ảnh, giá hiện tại, số lượt đấu giá, giờ kết thúc, seller, thông số thẻ (set, năm, số thẻ, hãng chấm, điểm, số chứng nhận…). Bạn kiểm tra rồi bấm "Lưu ký gửi".

Những điều cần biết:

- Mã nguồn trang chỉ được đọc trong trình duyệt của bạn, **không gửi lên máy chủ**; chỉ các trường đọc được mới được lưu, sau khi bạn bấm Lưu. Dấu trang chỉ sao chép trang vào clipboard, không gửi đi đâu và không cần địa chỉ app (dùng được cho cả bản chạy máy bạn lẫn trên Vercel).
- Ô nào không đọc được thì để trống và màn hình ghi rõ "Chưa đọc được" (không đoán). **Giờ kết thúc** chỉ được điền khi khớp với đồng hồ đếm ngược ghi trên trang (hoặc trang kết thúc ghi rõ ngày giờ và múi giờ); nếu không chắc thì để trống và nhắc bạn nhập.
- Trang đã kết thúc: hệ thống đánh dấu "Đã kết thúc"; giá ghi cạnh "Winning bid" chỉ để tham khảo, bạn vẫn xác nhận giá End thực tế như bình thường.
- **Theo dõi trực tiếp (gần thời gian thực).** Mở trang eBay bằng nút "Mở trang eBay" của CardNest (tab eBay mở ra có liên kết với tab CardNest), rồi bấm dấu trang. Nếu thẻ đã có trong Ký gửi, dấu trang gửi trang sang CardNest và **cứ khoảng mỗi phút** đọc lại đúng trang đó từ trình duyệt của bạn rồi gửi tiếp; CardNest tự cập nhật giá, lượt đấu giá, giờ kết thúc và trạng thái (có ô "Đang theo dõi" ở góc trái dưới và ô xanh trên trang eBay; bấm ô xanh để dừng). Cần **giữ mở cả hai tab**. Tự dừng khi đấu giá kết thúc, thẻ đã chốt kết quả, tab CardNest đóng, sau 12 giờ, hoặc **khi eBay chặn / hỏi xác minh** (không cố vượt). Nếu tab eBay không có liên kết với CardNest (mở theo cách khác, hoặc eBay cắt liên kết) thì dấu trang chỉ sao chép trang để dán Ctrl+V như trước.
- **Rủi ro cần biết:** điều khoản eBay hạn chế công cụ tự động đọc trang; việc đọc lại mỗi phút do chính trình duyệt đăng nhập của bạn thực hiện, có thể khiến eBay hỏi xác minh hoặc cảnh báo tài khoản. Tab eBay giữ liên kết tới tab CardNest (về lý thuyết script của eBay có thể điều hướng tab CardNest), nên chỉ mở eBay bằng nút của CardNest và đóng tab eBay khi xong. Chưa kiểm thử trên eBay thật (chính sách bảo mật nội dung của eBay có thể chặn gửi dữ liệu sang tab CardNest; khi đó dấu trang tự chuyển về chế độ sao chép). Muốn ổn định và không rủi ro với tài khoản thì dùng khoá API chính thức (tự cập nhật trên máy chủ, cũng mỗi vài phút).
- Mô tả của người bán nằm trong khung riêng của eBay nên không đọc được (chỉ lấy dòng "Seller notes" nếu có). Trang eBay tiếng Anh (`.com`, `.co.uk`, `.ca`, `.com.au`…) đọc tốt nhất; trang tiếng khác có thể thiếu một số trường. Trên điện thoại không dùng được cách này: nhập tay hoặc dùng máy tính.
- Đã kiểm thử: bộ đọc bằng các trang mẫu tự tạo (`npm run test:ebay-page`, gồm đấu giá đang chạy, đã kết thúc, mua ngay, nhiều loại tiền, trang bị chặn / CAPTCHA, trang sai Item ID) và trên màn hình thật bằng cách dán trang mẫu (lưu thẻ, cập nhật, các lỗi). **Chưa kiểm thử với trang eBay thật** vì eBay chặn truy cập của môi trường kiểm thử; eBay đổi giao diện thường xuyên nên nếu một trường nào đó không đọc được trên trang thật, hãy báo kèm tên trường để chỉnh bộ đọc.
- Về điều khoản: bạn tự mở từng trang bằng trình duyệt của mình, mỗi lần một trang; hệ thống không tự truy cập eBay. Muốn tự động hoàn toàn và ổn định (kể cả tự theo dõi giá) thì dùng API chính thức ở trên.

### Theo dõi giá tự động

- Khi trang Ký gửi đang mở, các thẻ chờ kết quả được đọc lại từ eBay mỗi 5 phút (mỗi thẻ cách nhau ít nhất 2 phút). Trong trang chi tiết có nút **Cập nhật từ eBay**. Việc này chỉ chạy khi đã có khoá API; không có khoá thì dùng **Cập nhật từ trang eBay** ở từng thẻ.
- Tuỳ chọn chạy nền khi không mở trang: đặt `CRON_SECRET` và cho một lịch (ví dụ Vercel Cron) gọi `GET /api/consignment/cron` kèm `Authorization: Bearer <CRON_SECRET>`. Không đặt `CRON_SECRET` thì route này luôn từ chối. Dự án chưa thêm lịch nào vào `vercel.json`.

### Dữ liệu và migration

- Migration `20261120090000_consignment` chỉ **tạo các bảng mới** (đơn, thẻ, ảnh, thanh toán, biểu phí và mức phí); không sửa bảng cũ và **không thêm dòng dữ liệu nào** vào production.
- Migration `20261206090000_consignment_end_price_auto` chỉ **thêm cột** `endPriceAuto` (mặc định false) vào thẻ ký gửi; thẻ cũ không đổi.
- Migration `20261121090000_consignment_page_source` chỉ **thêm một giá trị** (`EBAY_PAGE`, "đọc từ trang eBay") vào kiểu liệt kê nguồn dữ liệu của thẻ ký gửi; không sửa và không thêm dòng dữ liệu nào.
- Mỗi thẻ có mã riêng (`KG<yymmdd>-<số đơn>-<số thẻ>`, ví dụ `KG261119-001-02`); một khách có thể có nhiều thẻ trong một đơn, mỗi thẻ có ảnh, Item ID, giá End, phí và thanh toán riêng. Dashboard lọc theo ngày (ngày kết thúc, hoặc ngày thêm nếu chưa có), khách, trạng thái và mã đơn.
