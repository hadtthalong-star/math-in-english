@AGENTS.md

# MATH IN ENGLISH – quy tắc làm việc

LMS dạy Toán bằng tiếng Anh lớp 6–9, Tổ Tự nhiên, UK Academy Hạ Long.
Next.js 16 (App Router), TypeScript, Tailwind 4, Supabase, KaTeX.

## Quy tắc bắt buộc

1. **Chỉ sửa file liên quan** đến yêu cầu. Không refactor, đổi tên hay định dạng lại phần khác.
2. **Tái sử dụng code.** Tìm trong bảng dưới trước khi viết mới; không thêm thư viện nếu chưa thật cần.
3. **Không đọc lại toàn bộ dự án.** Đọc `PROJECT_STATUS.md`, rồi chỉ mở file cần sửa (dùng Grep/Glob). **Không mở lại tệp DOCX/PDF gốc**: nội dung đã chuẩn hóa nằm ở `resources/normalized/<tài liệu>/index.md`, mỗi bài một tệp `chXX-lYY.json`. Thư mục trống thì chạy `npm run import` để lấy lại từ Supabase.
4. **Không tạo chức năng giả.** Không nút chết, số liệu bịa, dữ liệu mock hay "sắp ra mắt". Chưa làm được thì nói rõ và ghi vào `PROJECT_STATUS.md`.
5. **Kiểm thử sau mỗi bước** theo bảng lệnh dưới. Lỗi thì sửa xong mới làm tiếp; không báo "xong" khi chưa chạy.
6. **Phản hồi ngắn**, bằng tiếng Việt: đã đổi gì, kiểm thử ra sao, còn gì.
7. **Cập nhật `PROJECT_STATUS.md`** sau mỗi phần việc hoàn thành.

## Lệnh

| Khi sửa | Chạy |
| --- | --- |
| Bất kỳ file TS nào | `npm run typecheck && npm run lint` |
| `src/lib` | `npm test` |
| `supabase/` | `npm run db:reset && npm run test:db` |
| Trang, component, action | `npm run build && npm run test:e2e` |

`test:db` và `test:e2e` cần Supabase cục bộ (`npm run db:start`, cần Docker) và `psql`. Không bao giờ chạy chúng trên dữ liệu thật.

## Tìm ở đâu

| Cần | Dùng |
| --- | --- |
| Chữ song ngữ | `t("Tiếng Việt", "English")`: `getT()` ở server, `useT()` ở client |
| Công thức | `MathText` (đoạn dài), `MathInline` (một dòng) |
| Form | `ActionForm` + server action trả về `Result` |
| Đăng nhập, vai trò | `requireUser(...roles)` trong page, `ctx(...roles)` trong action |
| Đọc dữ liệu | `must(await supabase.from(...))` để lỗi không bị hiểu là rỗng |
| Ô trả lời câu hỏi | `AnswerInput` (bài kiểm tra và luyện tập) |
| Hồ sơ học tập | `ProgressReport` |
| Khung trang, thẻ, bảng trống | `src/components/ui.tsx`; lớp `.btn .card .field .table` trong `globals.css` |
| Trường form của giáo viên | `form-bits.tsx`, `editors.tsx`, `topic-select.tsx` |
| Nhập học liệu | `src/lib/import`: `docx.ts` đọc Word, `ocr.ts` đọc PDF, `classify.ts` phân loại, `store.ts` lưu; hiển thị bằng `MaterialView` |
| Nhập hàng loạt | `npm run import` (`scripts/import.ts`); `export.ts` tạo dữ liệu chuẩn hóa và báo cáo |
| Kiểm tra công thức, phép tính, nghiệm | `src/lib/import/formula.ts` (không chắc thì bỏ qua) |
| Nối phiếu bài tập với đáp án | bảng `material_links`, hàm `link_answers`; ghép từng bài bằng `pairUp` trong `src/lib/lesson/source.ts` |
| Tên loại mục, cảnh báo, vị trí | `src/lib/materials.ts`, `FLAGS` trong `src/lib/import/types.ts` |
| Bài học 7 bước | `src/lib/lesson`: `source.ts` tách bài tập, đáp án, ví dụ; `generate.ts` tạo câu hỏi; `ai.ts` đề xuất; `src/components/lesson` là giao diện; bước nào mở và khi nào xong do SQL `private.open_steps`, `mark_step` quyết định |
| Teacher Zone | `src/lib/teach`: `plan.ts` tách giáo án theo mục gốc, `slides.ts` tạo trang chiếu và giấu đáp án, `sheet.ts` phiếu bài tập, `bank.ts` tìm kiếm, `ai.ts` soạn nháp; giao diện `src/components/teach`; thao tác `src/actions/zone.ts`; trang trong `teacher/(zone)` |
| AI Worksheet Studio | `src/actions/studio.ts` (tạo phiếu 3 chế độ, bổ sung phần thiếu); `src/lib/teach`: `question.ts` mô hình câu hỏi, nguồn gốc và lỗi cần xem, `studio.ts` các lựa chọn, `studio-load.ts` bài tập đã duyệt và hình cho Word, `docx.ts` + `omml.ts` xuất Word, `figure.ts` hình vẽ; giao diện `studio-form.tsx`, `sheet-editor.tsx`, `figure-maker.tsx` |
| Test Center | `src/lib/tests.ts` loại đề, 4 kỹ năng, mức đạt; `src/lib/teach/test-bank.ts` tìm, rút câu, lấy bài gốc; giao diện `test-form.tsx`, `bank-filter.tsx`, `skill-bars.tsx`, `prompt.tsx`; SQL `save_test`, `submit_attempt`, `mark_attempt`, `skill_report` |
| Mini Projects | `src/lib/teach/project.ts` tách dự án theo mục gốc, chia nhóm; `group-editor.tsx`, `submission-view.tsx`; SQL `save_groups`, `my_team`, `submit_project`, `student_work` |
| Dashboard | SQL `student_overview`, `class_progress`, `class_work`, `common_mistakes`, `usage_report`; giao diện `learning-parts.tsx`, `teach/class-overview.tsx`, `column-chart.tsx`; kiểu dữ liệu `src/lib/overview.ts`, `usage.ts` |
| Xuất Excel | `workbook()` trong `src/lib/xlsx.ts`; trang tính ở `usageSheets()` |
| Phần bổ sung soạn sẵn cho một bài | `src/lib/lesson/packs` (theo SHA-256 của tệp và số bài) |
| Đính chính tệp gốc đã đối chiếu PDF | `src/lib/import/corrections.ts` (theo SHA-256 và vị trí đoạn); áp dụng qua `applyCorrections`, không sửa `blocks` |
| Đáp án nháp cho bài không có đáp án | `src/lib/lesson/packs/answers` (khối, bài, `source_key`); gắn vào `suggestion` khi tạo hoạt động, `draftAnswer()` cho biết câu nào đang có |
| Ảnh học liệu | `assetUrls()` trong `src/lib/asset-urls.ts`; bộ nhớ đệm tách theo tài khoản, không dùng chung |
| Kiểm tra dữ liệu phiếu bằng zod | `src/lib/teach/schema.ts`, `spec.ts`: không import từ component client |
| Gọi Claude | `ask()` trong `src/lib/ai.ts` |
| Phiên âm, đọc công thức thành lời | `ipa.ts`, `speech.ts` trong `src/lib/lesson` (không chắc thì trả về rỗng) |
| Thông báo lỗi từ SQL | thêm mã vào `src/lib/errors.ts` |

## Bảo mật

- Quyền nằm ở RLS và hàm SQL, không chỉ ở giao diện. Bảng mới phải bật RLS, có policy, có grant và có test trong `tests/*.test.ts`.
- `question_keys` không bao giờ được để học sinh đọc; đáp án chỉ ra qua `attempt_review`.
- Câu hỏi `practice = true` là công khai với học sinh; trigger chặn đưa chúng vào bài kiểm tra của lớp.
- `lesson_item_keys` cũng vậy: học sinh chỉ nhận đáp án qua `check_item`, `submit_lesson_test`. Nội dung AI chỉ là đề xuất cho tới khi giáo viên lưu.
- Học liệu nhập: `blocks` là bản gốc, không bao giờ sửa; bản sửa nằm trong `fixes`. Chỉ `publish_sections` được xuất bản, và chỉ khi mục đã duyệt, hết lỗi, tài liệu có `rights = 'permitted'`.
- Học sinh không bao giờ đọc được đáp án, giáo án và kế hoạch phân đoạn đã nhập.
- Bản sao của giáo viên (`teacher_docs`) không bao giờ ghi đè mục gốc. Giáo án giữ nguyên các mục và thứ tự của mẫu; chỉ thêm hoặc xóa được Activity.
- Bài giao cho lớp chỉ tạo qua `assign_task`, chấm qua `submit_task`; đáp án nằm ở `assignment_keys`, không ai đọc trực tiếp. Phiếu sao từ mục chưa xuất bản không giao được.
- Phiếu chỉ giao được sau khi giáo viên duyệt (`approve_sheet`); mọi thay đổi nội dung xóa trạng thái duyệt. Câu có phần do AI viết phải được đánh dấu đã kiểm tra. `origin`, `section`, `label` do máy chủ giữ (`keepOrigin`), không tin giá trị trình duyệt gửi lên.
- Studio chỉ lấy bài tập và đáp án từ mục `status = approved`. Không gọi AI cho việc làm được không cần AI; yêu cầu trùng trả lại phiếu đã có (`spec.ask`).
- Đổi prompt hoặc cấu trúc OCR thì tăng `OCR_VERSION`; không đổi thì trang đã đọc không được gửi lại.
- Tài liệu gốc của trường không đưa vào mã nguồn; để trong `resources/` hoặc `tests/samples`. Hai thư mục này, cả bản chuẩn hóa và báo cáo có đáp án, đã bỏ qua trong git.
- Đề đã có học sinh làm không xóa được. Bài tự luận chưa chấm thì chưa có điểm cuối (`attempts.marked_at` trống). Kỹ năng và điểm tối đa được chụp lại theo từng câu trả lời.
- Dự án nhóm: mỗi nhóm một bài nộp, chỉ thành viên và giáo viên phụ trách đọc được bài và tệp.
- Công thức cũ dạng ảnh (`eq`) phải giữ là ảnh trong dòng (`inlineEquations`); chữ thay thế của nó mất dấu phân số.
- Bài làm, điểm và vai trò chỉ thay đổi qua hàm SQL.
- Số liệu chỉ lấy từ việc đã ghi nhận trong bảng; tệp Excel không có email học sinh.
- `loading.tsx` chỉ đặt ở thư mục không có trang `[id]`, nếu không trang không tồn tại sẽ trả về 200 thay vì 404.
- Không dùng secret/service-role key trong ứng dụng. Không commit `.env.local`.
- Đổi schema bằng migration mới trong `supabase/migrations`, không sửa migration đã chạy trên máy chủ thật.
