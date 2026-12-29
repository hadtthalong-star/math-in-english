# PROJECT STATUS

Cập nhật: 29/12/2026 (đợt 10: đối chiếu 4 tệp PDF, đính chính, đáp án nháp, duyệt cả chương)

## Triển khai (29/12/2026)

- [x] Kho mã: `hadtthalong-star/math-in-english` (công khai, theo quyết định của chủ dự án), nhánh `main`.
- [x] Supabase thật: dự án `math-in-english`, mã `fkhcpdcilstostnwmzog`, Singapore, gói miễn phí. Đã chạy 10 migration và `seed.sql`; bảng, hàm, RLS, quyền và chỉ mục khớp bản cục bộ. Chưa có tài khoản nào. Migration đã chạy: không sửa, chỉ thêm tệp mới.
- [x] Vercel: dự án `math-in-english`, https://math-in-english-indol.vercel.app, Node 22, vùng `sin1`, gói Hobby. Mỗi lần đẩy lên `main` là tự triển khai. Trang chủ, đăng ký, đăng nhập mở được; `/teacher` đưa về đăng nhập. Chưa thử đăng ký, giao bài, tải tệp trên bản thật.
- [ ] Supabase Auth: Site URL, Redirect URLs, xác nhận email, mật khẩu tối thiểu 8 ký tự, SMTP. Chưa có SMTP thì Supabase chỉ gửi thư cho thành viên của tổ chức Supabase, học sinh chưa đăng ký được.
- [ ] Quản trị viên đầu tiên; nhập 4 tài liệu; kiểm tra theo README mục 6.

## Đã xong

| Module | Nội dung |
| --- | --- |
| Nền tảng | Đăng ký, đăng nhập, đăng xuất, đổi và khôi phục mật khẩu, khóa tài khoản, header bảo mật, giao diện VI/EN, responsive |
| Student Zone | Tổng quan, vào lớp bằng mã, bài học song ngữ có KaTeX, từ vựng có IPA và nút nghe, thẻ ghi nhớ, luyện tập có giải thích ngay, trang tiến độ |
| Bài học 7 bước | Chọn Khối, Chương, Bài; mục tiêu, từ vựng (IPA, nghe, thẻ), kí hiệu và cách đọc, mẫu câu và luyện nói (nghe, ghi âm trên máy), ví dụ (viết lời giải, sắp xếp, xem từng dòng), phiếu bài tập tương tác, kiểm tra cuối bài; bật/tắt bản dịch, gợi ý, giải thích lỗi sai; lưu bước, câu trả lời, điểm, bài viết theo tài khoản |
| Nhập hàng loạt | `npm run import` đọc `resources/`, bỏ qua tệp trùng SHA-256, lưu từng bài, kiểm tra công thức và đáp án, nối phiếu bài tập với đáp án (giáo viên sửa được trên trang duyệt), xuất dữ liệu chuẩn hóa và báo cáo |
| Hoạt động học tập (giáo viên) | Tạo câu hỏi từ mục đã duyệt, sửa, duyệt, thêm câu riêng, sửa IPA, nhập bản dịch; AI đề xuất phần còn thiếu, chỉ có hiệu lực sau khi giáo viên lưu |
| Teacher Zone: học liệu | Vocabulary Bank, Classroom English, Math Notation, Worked Examples và Answer Key, Lesson Plan Library, Lesson Segment Plans; tìm không cần dấu, lọc theo khối và bài, lưu yêu thích |
| Teacher Zone: bản của tôi | Tạo bản sao rồi sửa (bản gốc giữ nguyên), soạn mới theo mẫu gốc, bản in, trình chiếu toàn màn hình (mặc định bỏ đáp án và ghi chú giáo viên) |
| AI Worksheet Studio | 3 chế độ: chọn bài từ phiếu gốc (không gọi AI), AI tạo bài tương tự, chuyển phiếu tiếng Việt sang tiếng Anh từ DOCX/PDF/ảnh/văn bản. Sửa câu, công thức, ảnh, hình vẽ; Anh hoặc song ngữ; ghi nguồn từng câu; giáo viên duyệt trước khi giao; bản học sinh và Answer Key riêng, in A4, Word, PDF qua hộp thoại in |
| AI Lesson Assistant | Soạn nháp giáo án đúng cấu trúc gốc, đề xuất từng phần; lưu thành bản riêng để giáo viên duyệt. Phiếu gốc chuyển thành phiếu tương tác không cần AI |
| Giao nhiệm vụ | Giao cả bài, một bước, hoặc phiếu cho lớp, có hạn và lời nhắn; học sinh làm ở mục Nhiệm vụ, máy chấm câu khách quan, giáo viên nhận xét, cho làm lại |
| Nhật ký dạy học | Bước đã dạy, phút thực tế, ghi chú, Teacher Reflection theo câu hỏi trong giáo án, gắn với lớp; quản trị viên xem được |
| Test Center | 5 loại đề: Placement, Lesson, Chapter, Progress, Exit Ticket. Báo cáo riêng Word, Sentence, Paragraph, Mathematical Competency theo học sinh, đề và lớp. Ngân hàng câu hỏi có lọc, rút ngẫu nhiên, lấy câu từ học liệu đã duyệt. Trắc nghiệm, đúng/sai, điền số, trả lời ngắn chấm tự động; tự luận giáo viên chấm và nhận xét. Giao theo lớp, thời gian, hạn nộp, số lượt, lịch sử; đáp án ẩn trước khi nộp |
| Mini Projects | Tạo từ tài liệu gốc đã duyệt, đủ Overview, Project Goal, Required Contents, Final Products, Rules of Engagement, Q&A, Suggested Mathematical Expressions, Assessment Rubric. Giao cá nhân hoặc theo nhóm (tự chia hoặc xếp tay); mỗi nhóm nộp một bài: bài viết, liên kết, tối đa 5 tệp (10 MB mỗi tệp); chấm rubric, nhận xét, trả lại sửa |
| Teacher Zone | Lớp và bảng tổng hợp, đổi mã lớp, hồ sơ từng học sinh, soạn bài học, ngân hàng câu hỏi, đề kiểm tra, thống kê từng câu, chấm dự án |
| Dashboard | Học sinh: tiến độ từng bài, điểm, từ đã học, 3 mức độ, việc chưa xong. Giáo viên: tiến độ từng em, kết quả lớp, lỗi sai phổ biến, bài đã giao, phiếu đã tạo, dự án đã chấm. Quản trị: hoạt động của giáo viên, học sinh, lớp, học liệu, đề theo khoảng ngày; xuất Excel 8 trang tính. Chỉ đếm việc đã ghi nhận |
| Lesson 27 khối 6 | Phần bổ sung soạn sẵn (10 câu, gợi ý, lời giải, bản dịch) vào dạng nháp; đã chạy trọn 7 bước từ tài liệu gốc bằng trình duyệt |
| Tốc độ | Trang sửa phiếu giảm từ 345 xuống 242 kB JavaScript (công cụ vẽ, thư viện tải tệp chỉ tải khi dùng); ảnh học liệu giữ một địa chỉ trong 30 phút theo từng tài khoản để trình duyệt dùng lại; bảng lớp hiện dần, truy vấn chạy song song |
| Admin | Phân quyền, khóa/mở tài khoản, chuyển lớp, quản lý chủ đề |
| Học liệu nhập | Đọc trực tiếp DOCX (công thức OMML, MathType, bảng, ảnh), PDF scan qua Claude vision theo nhóm 4 trang; phân loại Khối, Chương, Bài và 11 loại mục; cảnh báo, sửa có giữ bản gốc, duyệt, quyền sử dụng, xuất bản, gỡ; tạo bản nháp Mini Project |
| Đính chính học liệu (đợt 10) | So 4 tệp Word với PDF và giải lại đáp án: bảng đính chính trên trang tài liệu, giáo viên bấm áp dụng; bản gốc giữ nguyên, mục đã sửa chờ duyệt lại |
| Đáp án nháp (đợt 10) | 287 bài không có đáp án trong tài liệu có đáp án mẫu tiếng Anh do AI soạn, hiện dạng nháp, giáo viên duyệt từng câu hoặc từng phần |
| Làm cả cuốn sách (đợt 10) | Duyệt cả chương, tạo hoạt động cho mọi bài, duyệt một lần các câu có đáp án gốc; PDF gắn kèm mở đúng trang khi duyệt |
| Nội dung khởi đầu | 8 chủ đề, 8 bài học, 32 từ vựng, 20 câu hỏi, 4 đề luyện tập, 4 dự án |

## Kiểm thử gần nhất (Supabase cục bộ)

- `npm test`: 162 đạt (các bài dùng tài liệu mẫu, tự bỏ qua khi không có tệp trong `tests/samples`)
- `npm run test:db`: 93 đạt (phân quyền, chấm điểm, tệp, luyện tập, mật khẩu, học liệu, bài học tương tác, Teacher Zone, Test Center, dự án nhóm)
- `npm run test:e2e`: 19 đạt, có một bài chạy trọn sách khối 8 từ đính chính tới câu hỏi (trình duyệt Chromium; phần AI dùng máy chủ giả lập, cổng 3001 và 3999)
- typecheck, lint, build: sạch

## Kết quả trên 4 tài liệu mẫu

| Khối | Bài | Mục | Mục có lỗi phải xử lý | Chương không có đáp án trong tệp | Cần chú ý |
| --- | --- | --- | --- | --- | --- |
| 6 | 43 | 259 | 1 | 9 | bảng đáp án chương 6 nằm trong chương 7, đã chuyển và cảnh báo |
| 7 | 37 | 217 | 4 | 7, 8, 9 | 7 hộp chữ cần xem vị trí |
| 8 | 39 | 232 | 3 | 8 | dự án "Data for a Better School" không ghi chương |
| 9 | 32 | 186 | 11 | 3, 5, 6, 7, 8, 9 | 15 hệ phương trình viết trên một dòng; 43 công thức MathType giữ dạng ảnh |

8.530 công thức OMML đều hiển thị được. Không đoạn nào có nội dung bị bỏ sót sau phần mục lục.

## Teacher Zone trên 4 tài liệu mẫu

- 8 giáo án đầy đủ: 7 bản tách đủ 4 PART, 3 PHASE và 14 mục; Khối 9 Bài 11 có cấu trúc riêng (I, II, III) nên giữ nguyên cấu trúc đó. 2 mục "Lesson plan" ngắn trong cơ sở dữ liệu thử là dữ liệu kiểm thử, không thuộc tài liệu.
- 17 kế hoạch phân đoạn: tách đủ a) đến d) và từng Step. Hình học 7 "Vertical Angles" chỉ có Step 1 và 2 trong bản đã nhập, cần đối chiếu.
- 153 phiếu bài tập đều chuyển được thành phiếu tương tác; khoảng 80% câu là tự luận, giáo viên đọc và nhận xét. 290 câu không có đáp án trong tệp, giáo viên cần điền.
- Tài liệu gốc không có phần Classroom English: dùng 32 mẫu câu soạn riêng cho trang (có ghi rõ) và câu nói của giáo viên trích từ giáo án gốc.

## Câu hỏi tạo được từ 4 tài liệu (chưa duyệt)

| Khối | Từ vựng | Điền từ vào câu | Cách đọc kí hiệu | Bài tập máy chấm | Bài tập tự đối chiếu | Bài tập không có đáp án |
| --- | --- | --- | --- | --- | --- | --- |
| 6 | 326 | 264 | 36 | 119 | 227 | 42 |
| 7 | 326 | 250 | 60 | 75 | 137 | 82 |
| 8 | 327 | 276 | 23 | 56 | 296 | 22 |
| 9 | 307 | 198 | 79 | 12 | 67 | 141 |

Từ đợt 9, 19 câu điền một chỗ trống trong bảng trên chuyển từ tự đối chiếu sang máy chấm.

Các bảng trên là số liệu trước khi áp dụng đính chính. Đáp án gốc của cả 4 khối đã được giải lại ở đợt 10; chỗ sai nằm trong `src/lib/import/corrections.ts`. Vài đáp án phụ thuộc hình vẽ chưa kiểm chứng hết: khối 7 Bài 12 Ex 2; khối 8 Bài 15 Ex 6, Bài 16 Ex 6, Bài 17 Ex 2, Bài 34 Ex 5; khối 9 Bài 31 Ex 4.

## Ma trận quyền (RLS và hàm SQL)

| Dữ liệu | Student | Teacher | Admin |
| --- | --- | --- | --- |
| Hồ sơ | của mình, giáo viên của lớp mình | học sinh lớp mình | tất cả; đổi vai trò, khóa |
| Lớp | lớp đã vào (bằng mã) | lớp mình phụ trách | tất cả; chuyển giáo viên |
| Bài học | xem bản đã công bố | xem tất cả, sửa bài của mình | sửa tất cả |
| Câu hỏi | câu luyện tập, câu trong bài đã bắt đầu | xem tất cả, sửa câu của mình | sửa tất cả |
| Đáp án | chỉ sau khi trả lời hoặc nộp, qua hàm SQL | xem tất cả | xem tất cả |
| Bài kiểm tra, dự án | được giao cho khối/lớp mình | xem tất cả, sửa của mình | sửa tất cả |
| Học liệu nhập | mục đã xuất bản, trừ đáp án và giáo án | xem tất cả; duyệt, sửa, xuất bản tệp của mình | tất cả; xác nhận quyền sử dụng |
| Câu hỏi của bài học | câu đã duyệt; đáp án chỉ sau khi trả lời | xem tất cả; sửa, duyệt ở bài của mình | tất cả |
| Kết quả, bài nộp, tiến độ | của mình | học sinh lớp mình; bài và dự án mình tạo | tất cả |
| Bài nộp và tệp của nhóm | nhóm mình | lớp mình, dự án mình tạo | tất cả |
| Bản sao, nhật ký dạy học | – | của mình | tất cả |
| Yêu thích | – | của mình | của mình |
| Nhiệm vụ của lớp | lớp mình, không kèm đáp án | lớp mình phụ trách | tất cả |
| Thống kê của học sinh (`student_overview`) | của mình | học sinh lớp mình | tất cả |
| Thống kê lớp (`class_progress`, `class_work`, `common_mistakes`) | – | lớp mình phụ trách | tất cả |
| Thống kê toàn trường, Excel, chủ đề | – | xem chủ đề | toàn quyền |

## Chưa làm

- [ ] Tạo dự án Supabase thật, chạy migration, cấu hình SMTP (xem README)
- [ ] Đặt `ANTHROPIC_API_KEY` trên máy chủ và thử OCR với một bản scan thật (mới thử với máy chủ giả lập)
- [ ] Thử AI Worksheet Studio với khóa thật: chất lượng bài tương tự và bản chuyển ngữ (mới thử với máy chủ giả lập)
- [ ] Mở tệp Word xuất ra bằng Microsoft Word (mới kiểm tra bằng LibreOffice)
- [ ] Thử phần AI bổ sung bài học với khóa thật (mới thử với máy chủ giả lập)
- [ ] Giáo viên tạo và duyệt hoạt động cho từng bài; kiểm tra IPA và đáp án gốc
- [ ] Quản trị viên xác nhận quyền sử dụng 4 tài liệu khối 6–9, rồi giáo viên duyệt nội dung
- [ ] Đưa lên hosting
- [ ] Tổ Tự nhiên duyệt nội dung khởi đầu
- [ ] Logo chính thức của trường (hiện dùng biểu tượng căn bậc hai)

## Kết quả nhập 4 tài liệu (Supabase cục bộ, chưa duyệt)

| Khối | Mục | Lỗi | Cảnh báo | Phiếu bài tập nối được đáp án | Chương không có đáp án |
| --- | --- | --- | --- | --- | --- |
| 6 | 259 | 1 | 3 | 37/43 | 9 |
| 7 | 217 | 4 | 8 | 25/37 | 7, 8, 9 |
| 8 | 232 | 4 | 10 | 36/39 | 8 |
| 9 | 186 | 21 | 43 | 10/32 | 3, 5, 6, 7, 8, 9 |

## Giới hạn đã biết

- Thống kê không có lượt mở trang và thời gian học. Lỗi sai phổ biến chỉ tính câu máy chấm. Xóa bài học hoặc tài khoản thì số liệu liên quan mất theo.
- Đính chính và đáp án nháp chỉ nhận đúng 4 tệp Word của trường (theo SHA-256) và do AI soạn, giáo viên cần đọc trước khi duyệt. Đáp án nháp chỉ có tiếng Anh, chưa kèm gợi ý.
- Tài liệu nhập trước đợt 10 vẫn dùng được; số trang của mục từ vựng Bài 1 đúng hơn nếu nhập lại bằng `--redo` khi chưa duyệt mục nào.
- Phần bổ sung soạn sẵn mới có cho Lesson 27 khối 6; chỉ nhận đúng tệp gốc (theo SHA-256).

- Mức đạt của từng kỹ năng (từ 80%: Vững; 50–79%: Đang tiến bộ; dưới 50%: Cần luyện thêm) là mức tạm đặt, Tổ Tự nhiên cần xác nhận; sửa ở `src/lib/tests.ts`.
- Cả nhóm nhận chung một điểm và nhận xét; chưa chấm riêng từng thành viên.
- Dự án không có bảng tiêu chí trong tài liệu gốc thì không tạo tự động được; 31 dự án trong 4 tài liệu đều có, tổng 20 điểm.
- Bài tập gốc không có đáp án (287 bài): vào đề kiểm tra dưới dạng tự luận, giáo viên tự chấm.
- Câu lấy từ học liệu gốc có thể học sinh đã thấy khi học bài đó.
- Báo cáo kỹ năng của đề giao cả khối có thể bị cắt ở 1000 dòng.
- Phiếu bài tập: PDF được tạo bằng lệnh "Lưu dưới dạng PDF" của trình duyệt, không có tệp PDF tạo sẵn. Hình trong PDF và ảnh chụp không tự cắt ra, giáo viên thêm lại; hình trong tệp Word được giữ.
- Tài liệu gốc không ghi độ khó, nên độ khó Toán và tiếng Anh chỉ áp dụng cho chế độ dùng AI. Mức Word/Sentence/Paragraph của bài gốc là ước lượng theo số từ.
- Phiếu tạo trước đợt 7 cần duyệt một lần trước khi giao tiếp.

- Kiểm tra công thức chỉ kết luận với phép tính số và phương trình một ẩn; không có cảnh báo không có nghĩa là đáp án đúng.
- Tệp gốc sửa nội dung được nhập thành tài liệu mới; phần đã duyệt của bản cũ không tự chuyển sang.
- Tài liệu nhập trước đợt 5 chưa có liên kết đáp án và kiểm tra mới; chạy `npm run import -- --redo` nếu chưa duyệt mục nào.

- Tài liệu gốc chỉ có tiếng Việt ở phần từ vựng; phần khác chưa có bản dịch cho tới khi giáo viên nhập hoặc duyệt bản dịch AI.
- Luyện nói không chấm phát âm. Bản ghi âm không được tải lên, mất khi rời trang.
- IPA Anh-Anh lấy từ Britfone (giấy phép MIT); khoảng 140 từ Toán không có trong đó do Claude soạn (`ipa-maths.ts`), cần giáo viên tiếng Anh kiểm tra. Từ không chắc thì để trống.
- Phân số chưa rút gọn vẫn được chấm đúng nếu bằng giá trị đáp án, kể cả khi đề yêu cầu tối giản.
- Bài làm tự luận trong bài học 7 bước do học sinh tự đối chiếu; giáo viên đọc được nhưng không chấm điểm (tự luận trong Test Center thì chấm được).
- Xóa một câu hỏi sẽ xóa cả câu trả lời của học sinh cho câu đó.

- Bài học soạn tay gồm nội dung, công thức, từ vựng và liên kết video; chưa đính kèm được tệp.
- Bộ phân loại dựa trên cách trình bày của 4 tài liệu mẫu (Part, Chapter, Lesson). Tệp khác cấu trúc sẽ bị báo lỗi hoặc cần chỉnh phân loại bằng tay.
- Số trang của tệp Word lấy từ mục lục trong tệp nên là gần đúng; vị trí đoạn, hàng, cột là chính xác.
- PDF: hình vẽ chỉ được ghi mô tả và báo lỗi để giáo viên đối chiếu, chưa cắt ảnh từ bản scan. PDF đi qua AI, kể cả PDF có sẵn chữ; riêng 4 bản PDF của sách khối 6–9 được gắn vào tệp Word, không cần AI.
- Xử lý PDF cần giữ trang mở; đóng trang thì bấm Tiếp tục để chạy tiếp từ nhóm trang chưa đọc.
- Người tải tệp lên cũng là người được duyệt tệp đó.
- Câu hỏi luyện tập không đưa được vào bài kiểm tra của lớp (để không lộ đáp án). 20 câu khởi đầu đều là câu luyện tập.
- Xác thực hai lớp cho giáo viên và quản trị viên chưa có.
- Nút Nghe dùng giọng đọc có sẵn của trình duyệt; chất lượng tùy thiết bị.
- Ai có email cũng tự đăng ký được tài khoản học sinh; quản trị viên có thể khóa.
- Sửa đáp án của câu hỏi không tự chấm lại các bài đã nộp.
- Tệp bị thay khi học sinh nộp lại vẫn còn trong kho lưu trữ.
- Ngân hàng câu hỏi hiển thị tối đa 1000 câu mỗi lần.
