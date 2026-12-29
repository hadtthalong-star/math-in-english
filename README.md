# MATH IN ENGLISH

LMS dạy học Toán bằng tiếng Anh lớp 6–9. Tổ Tự nhiên, UK Academy Hạ Long.
Next.js, TypeScript, Tailwind, Supabase, KaTeX.

## Chạy trên máy

Cần Node 22 và Docker.

```bash
npm install
npm run db:start
cp .env.example .env.local
npm run dev
```

`db:start` in ra `API_URL` và `PUBLISHABLE_KEY`; điền hai giá trị đó vào `.env.local`. Email thử nghiệm xem tại http://127.0.0.1:54324. Mở trang tại http://127.0.0.1:3000.

## Triển khai

Cần: một dự án Supabase, một nơi chạy Node 22 (Vercel hoặc máy chủ riêng), một dịch vụ gửi email SMTP và một tên miền có HTTPS.

### 1. Cơ sở dữ liệu

Tạo dự án tại supabase.com, rồi chạy trên máy có mã nguồn:

```bash
npx supabase@3.8.0 login
```

```bash
npx supabase@3.8.0 link --project-ref MÃ_DỰ_ÁN
```

```bash
npx supabase@3.8.0 db push --include-seed
```

Lệnh cuối tạo bảng, quyền RLS, hàm và nội dung khởi đầu. `config.jsonc` chỉ áp dụng cho bản chạy trên máy; bản thật thiết lập ở bước 2.

### 2. Đăng nhập và email (Supabase > Authentication)

- URL Configuration: Site URL là địa chỉ trang web; thêm `https://ĐỊA-CHỈ/**` vào Redirect URLs.
- SMTP: cấu hình dịch vụ riêng. Email mặc định của Supabase giới hạn rất thấp, không đủ cho cả lớp đăng ký cùng lúc. Nâng giới hạn số email mỗi giờ theo sĩ số.
- Đăng nhập bằng email: bật xác nhận email, mật khẩu tối thiểu 8 ký tự, yêu cầu mật khẩu hiện tại khi đổi mật khẩu.

### 3. Biến môi trường

| Biến | Giá trị |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project Settings > API |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | khóa publishable, cùng trang. Không dùng khóa secret hay service_role |
| `NEXT_PUBLIC_SITE_URL` | `https://ĐỊA-CHỈ`, dùng trong email xác nhận và khôi phục mật khẩu |
| `ANTHROPIC_API_KEY` | tùy chọn, đặt là biến bí mật; thiếu thì các phần AI tự tắt |

Hai biến Supabase và địa chỉ trang được ghi vào bản build: đổi giá trị thì phải build lại.

### 4. Chạy web

- **Vercel**: nhập kho mã, điền biến môi trường, Deploy. Chọn vùng gần dự án Supabase. Gói đang dùng phải cho phép yêu cầu dài 300 giây nếu bật AI.
- **Máy chủ riêng**: chạy ba lệnh dưới bằng một dịch vụ tự khởi động lại, đặt sau reverse proxy có HTTPS và không giới hạn yêu cầu dưới 300 giây.

```bash
npm ci
```

```bash
npm run build
```

```bash
npm start
```

### 5. Quản trị viên đầu tiên

Đăng ký tài khoản trên trang web, rồi chạy trong SQL Editor của Supabase:

```sql
update public.profiles set role = 'admin' where email = 'EMAIL-CỦA-BẠN';
```

Từ đó, cấp quyền giáo viên trong Admin > Người dùng.

### 6. Kiểm tra sau khi triển khai

1. Đăng ký một học sinh bằng email thật: nhận được thư xác nhận, đăng nhập được, khôi phục mật khẩu được.
2. Học sinh mở `/teacher` và `/admin`: bị đưa về trang của mình.
3. Giáo viên tạo lớp, học sinh vào bằng mã, giáo viên giao một bài, học sinh làm, giáo viên thấy kết quả.
4. Tải một tệp DOCX ở Học liệu, mở một mục có ảnh.
5. Quản trị viên bấm Xuất Excel và mở tệp.

Không chạy `npm run test:db` hoặc `test:e2e` trên dữ liệu thật: hai lệnh này tạo và sửa dữ liệu trong bản Supabase trên máy.

### 7. Cập nhật và sao lưu

- Bản mới: `npx supabase@3.8.0 db push` trước, rồi build và chạy lại web. Không sửa migration đã chạy; thay đổi luôn là tệp mới.
- Kiểm tra gói Supabase đang dùng có sao lưu tự động không. Sao lưu tay:

```bash
npx supabase@3.8.0 db dump --data-only -f sao-luu.sql
```

Bản sao lưu chứa dữ liệu học sinh, giữ ở nơi an toàn. Lệnh này không gồm tệp trong Storage (học liệu, bài nộp); tải riêng các kho `materials`, `sheets`, `project-files`.

## AI: đọc PDF scan và bổ sung bài học (tùy chọn)

Nhập DOCX không cần dịch vụ ngoài. Để đọc PDF scan, đặt `ANTHROPIC_API_KEY` (khóa tạo trong Claude Console) làm biến bí mật trên máy chủ, không thêm tiền tố `NEXT_PUBLIC_`. Các trang PDF được gửi tới Anthropic, tính phí theo lượng dùng, và mỗi nhóm trang chỉ gửi một lần. Mô hình mặc định yêu cầu lưu dữ liệu 30 ngày; tổ chức dùng chế độ không lưu dữ liệu cần chọn mô hình khác qua `ANTHROPIC_OCR_MODEL`. Một lượt đọc có thể mất vài phút, nên nơi chạy web phải cho phép yêu cầu dài tới 300 giây.

## Nhập hàng loạt học liệu

Đặt tệp DOCX, PDF vào `resources/` (có thể chia thư mục con như `Khối 7/`), rồi chạy:

```bash
npm run import
```

Script hỏi email và mật khẩu của tài khoản giáo viên, hoặc lấy từ `IMPORT_EMAIL` và `IMPORT_PASSWORD`. Không cần khóa quản trị Supabase.

- Mỗi tệp được nhận diện bằng SHA-256. Nội dung đã nhập thì không xử lý lại, kể cả khi đổi tên tệp.
- `resources/normalized/`: dữ liệu chuẩn hóa, mỗi bài một tệp, có cả bản sửa của giáo viên. Chạy lại lệnh để cập nhật.
- `resources/reports/`: báo cáo HTML cho giáo viên gồm lỗi, mục thiếu, đáp án thiếu. Có chứa đáp án, không gửi cho học sinh.
- `npm run import -- --check`: đọc và lập báo cáo, không đăng nhập, không gửi gì đi (chỉ DOCX).
- `npm run import -- --redo`: trích xuất lại từ đầu. Tài liệu đã có mục được duyệt hoặc sửa thì bị từ chối.
- Bản PDF của sách khối 6–9 (4 tệp của trường) được gắn vào tệp Word tương ứng để đối chiếu khi duyệt, không gửi đi đâu. Đặt cả hai tệp trong `resources/`, hoặc tải PDF lên ở trang Học liệu.
- PDF khác cần `ANTHROPIC_API_KEY` trong `.env.local`; trang được gửi tới Anthropic và tính phí.

## Đưa cả cuốn sách tới học sinh

Mở Học liệu, chọn cuốn sách rồi làm lần lượt:

1. **Áp dụng đính chính**: xem danh sách thay đổi trước. Bản gốc được giữ nguyên, bản sửa hiện bên cạnh.
2. Đối chiếu từng chương (mỗi mục có liên kết mở PDF đúng trang), rồi **Duyệt cả chương**.
3. Quản trị viên xác nhận quyền sử dụng tài liệu.
4. **Xuất bản** các mục đã duyệt.
5. **Tạo hoạt động cho mọi bài**, xem lại, rồi **Duyệt các câu có đáp án gốc**.
6. Ở từng bài, đọc các câu có "Đáp án nháp do AI soạn", sửa nếu cần, rồi duyệt.

## Tạo hoạt động cho bài học

1. Duyệt và xuất bản các mục của bài ở Học liệu; duyệt cả mục Đáp án của chương.
2. Mở bài học, bấm Hoạt động học tập, rồi Tạo hoạt động. Đọc, sửa và duyệt từng phần.
3. Nếu máy chủ có `ANTHROPIC_API_KEY`, AI có thể đề xuất gợi ý, giải thích, bản dịch và câu đọc hiểu; nội dung bài (không có dữ liệu học sinh) được gửi tới Anthropic.

## Teacher Zone

- Mở một giáo án, kế hoạch phân đoạn hoặc phiếu bài tập rồi bấm "Tạo bản sao để sửa". Bản gốc không đổi.
- "Trình chiếu": chọn trang trước khi chiếu. Trang chứa đáp án hoặc ghi chú được nhận ra theo nhãn trong tài liệu (Answers, Expected…, Teacher…), nên hãy xem lướt danh sách trước.
- "Giao cho lớp": phiếu sao từ học liệu chỉ giao được khi mục gốc đã duyệt và xuất bản.
- "Dạy theo kế hoạch này": ghi từng bước, thời gian và Teacher Reflection vào Nhật ký dạy học.
- AI Lesson Assistant và AI Worksheet Studio cần `ANTHROPIC_API_KEY` trên máy chủ. Soạn một giáo án đầy đủ có thể mất vài phút; nếu dịch vụ hosting giới hạn thời gian chạy của server action thì cần nâng giới hạn.

### AI Worksheet Studio

1. Chọn lớp, chương, bài. Chỉ học liệu đã duyệt mới xuất hiện.
2. Chọn cách tạo: chọn bài từ phiếu gốc (không cần AI), AI tạo bài tương tự, hoặc chuyển phiếu tiếng Việt sang tiếng Anh từ DOCX, PDF (tối đa 10 trang), ảnh hay văn bản dán vào.
3. Sửa câu hỏi, thêm công thức, ảnh hoặc hình vẽ. Mỗi câu ghi rõ là học liệu gốc, AI tạo, AI chuyển ngữ hay giáo viên viết.
4. Đánh dấu đã kiểm tra ở các câu có phần do AI viết, bấm "Lưu và duyệt", rồi "Giao cho lớp".
5. Bản học sinh và Answer Key tải riêng dưới dạng Word. PDF: mở "In A4 hoặc lưu PDF" rồi chọn "Lưu dưới dạng PDF" trong hộp thoại in.

Phiếu tiếng Việt được gửi tới dịch vụ Claude để chuyển ngữ, vì vậy không tải lên tệp có thông tin cá nhân của học sinh. Phiếu tạo trước bản này cần được duyệt một lần trước khi giao tiếp.

## Test Center và Mini Projects

1. **Ngân hàng câu hỏi**: soạn câu mới, hoặc mở "Lấy từ học liệu gốc" để đưa câu của một bài đã duyệt vào ngân hàng.
2. **Đề kiểm tra**: chọn loại đề, khối hoặc lớp, phạm vi, thời gian, hạn nộp; chọn từng câu hoặc rút ngẫu nhiên theo kỹ năng; công bố.
3. Bài có câu tự luận nằm ở mục chờ chấm. Điểm cuối và báo cáo 4 kỹ năng có sau khi chấm xong.
4. **Dự án**: tạo từ Mini Project đã duyệt trong học liệu, hoặc soạn theo mẫu gồm các mục gốc. Muốn làm theo nhóm thì chọn một lớp, lưu, rồi chia nhóm trước khi công bố.

## Dashboard và Excel

- **Học sinh**: tiến độ từng bài, điểm, từ vựng đã học, kết quả Word, Sentence, Paragraph, việc chưa hoàn thành.
- **Giáo viên**: chọn lớp ở đầu Teacher Zone để xem tiến độ từng em, kết quả lớp, lỗi sai phổ biến, bài đã giao; phiếu đã tạo và dự án đã chấm nằm bên dưới.
- **Quản trị viên**: chọn 7, 30, 90 ngày hoặc khoảng ngày bất kỳ (tối đa 3 năm), rồi Xuất Excel theo đúng khoảng đó. Tệp có tên học sinh, không có email.
- "Hoạt động" là việc được ghi lại: xong một bước, trả lời câu hỏi, nộp bài. Lượt mở trang không được ghi. Học sinh học nhiều lớp được tính ở từng lớp.

## Lesson 27 – Grade 6

Bài này có sẵn phần bổ sung: 10 câu hỏi, gợi ý và lời giải hai thứ tiếng, bản dịch và tên tiếng Việt. Sau khi nhập tệp khối 6 và quản trị viên xác nhận quyền sử dụng:

1. Duyệt và xuất bản 5 mục của Bài 27, cùng mục Đáp án (KEYS) của chương 6.
2. Mở bài học > Hoạt động học tập > Tạo hoạt động > Thêm vào bản nháp.
3. Đọc, sửa, duyệt từng câu và từng bản dịch. Nội dung bổ sung do AI soạn, học sinh chỉ thấy sau khi duyệt; riêng tên tiếng Việt của bài hiện ngay.

## Soạn nội dung

`$x^2$` là công thức trong dòng, `$$x^2$$` là công thức riêng dòng, `## ` là tiêu đề, `- ` là danh sách, `**…**` là in đậm.

Quy tắc phát triển: `CLAUDE.md`. Tiến độ: `PROJECT_STATUS.md`. Lỗi còn lại: `BAO_CAO_LOI.md`.
