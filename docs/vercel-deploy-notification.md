# Hướng dẫn cấu hình Thông báo Deploy Production qua Email (Vercel + GitHub Actions)

Tài liệu này hướng dẫn cách thiết lập, kiểm thử và xử lý sự cố cho workflow tự động gửi email thông báo khi Vercel deploy thành công lên môi trường **Production** (`.github/workflows/vercel-deploy-notification.yml`).

---

## 1. Cách tạo Gmail App Password

> Không sử dụng mật khẩu đăng nhập Gmail thông thường. Gmail SMTP yêu cầu dùng **App Password** (16 ký tự).

1. Đăng nhập vào tài khoản Google dùng để gửi thông báo tại: https://myaccount.google.com/security
2. Bật **Xác minh 2 bước (2-Step Verification)** nếu tài khoản chưa bật.
3. Truy cập trang quản lý App Passwords: https://myaccount.google.com/apppasswords (hoặc tìm `App passwords` trong thanh tìm kiếm Google Account).
4. Nhập tên ứng dụng dễ nhớ (ví dụ: `GitHub Actions Vercel Notify`) rồi bấm **Create**.
5. Sao chép chuỗi **16 ký tự** được tạo ra (có thể bỏ khoảng trắng khi lưu vào GitHub Secret).

---

## 2. Cách cấu hình GitHub Actions Secrets

Vào repository trên GitHub -> **Settings** -> **Secrets and variables** -> **Actions** -> tab **Secrets** -> **New repository secret** và thêm đủ 3 secret sau:

| Tên Secret | Mô tả | Ví dụ |
| --- | --- | --- |
| `SMTP_USERNAME` | Địa chỉ Gmail dùng để gửi email | `my-notifier@gmail.com` |
| `SMTP_PASSWORD` | Google App Password 16 ký tự vừa tạo ở Bước 1 | `abcd efgh ijkl mnop` |
| `MAIL_TO` | Danh sách email nhận thông báo, phân cách bằng dấu phẩy | `dev1@gmail.com, lead@company.com` |

---

## 3. Cách cấu hình GitHub Actions Variables

Vào repository trên GitHub -> **Settings** -> **Secrets and variables** -> **Actions** -> tab **Variables** -> **New repository variable** và thêm các biến sau:

| Tên Variable | Bắt buộc | Mô tả | Ví dụ |
| --- | --- | --- | --- |
| `PROJECT_NAME` | Khuyên dùng | Tên project hiển thị trong tiêu đề & nội dung email | `Menu Joshua` |
| `PRODUCTION_URL` | Khuyên dùng | Domain production chính thức của ứng dụng | `https://menu-food.joshuatools.dev` |
| `VERCEL_PROJECT_ID` | Tùy chọn | Chỉ nhận thông báo từ đúng Vercel Project ID này (nếu 1 repo nối nhiều project Vercel) | `prj_xxxxxxxxxxxxxxxxxxxx` |
| `NOTIFY_ON_PROMOTED_ONLY` | Tùy chọn | Đặt `true` nếu dùng Manual Promotion và chỉ muốn gửi email khi deployment đã thực sự được promote lên domain production | `true` |

---

## 4. Cách kiểm tra kết nối Vercel với GitHub

1. Đăng nhập **Vercel Dashboard** -> chọn project -> **Settings** -> **Git**.
2. Xác nhận mục **Connected Git Repository** đang trỏ đúng tới repository GitHub hiện tại và **Production Branch** là nhánh chính (ví dụ `main`).
3. Tại mục **Settings** -> **Git** -> kiểm tra quyền **Repository Dispatch** của Vercel GitHub App: Vercel mặc định gửi các sự kiện `repository_dispatch` (`vercel.deployment.success`, `vercel.deployment.promoted`, ...) về repo GitHub mỗi khi trạng thái deployment thay đổi.
4. Nếu repo dùng GitHub Organization có chính sách hạn chế ứng dụng bên thứ ba, kiểm tra GitHub Organization -> **Installed GitHub Apps** -> **Vercel** để chắc chắn ứng dụng có quyền **Contents: Read & Write** / **Repository dispatch** trên repo.

---

## 5. Cách test gửi email thủ công

Workflow có tích hợp `workflow_dispatch` để kiểm thử độc lập mà không cần đẩy code hay deploy lại trên Vercel:

1. Trên GitHub, vào tab **Actions** -> chọn workflow **Vercel Production Deploy Notification**.
2. Bấm **Run workflow**.
3. Chọn các tham số:
   - `send_email`:
     - Để `false` (mặc định): chạy **dry-run**, kiểm tra kiểm tra logic, sinh HTML và hiển thị bảng xem trước trong **Job Summary** mà **không gửi email thật**.
     - Đổi sang `true`: gửi email test thật tới danh sách `MAIL_TO` với tiêu đề có prefix `[TEST]`.
   - `environment`: chọn `production` hoặc `preview`.
   - `simulated_state`: chọn `success` hoặc `promoted`.
4. Bấm **Run workflow** và theo dõi kết quả.

---

## 6. Cách thêm nhiều email người nhận

Cập nhật giá trị của GitHub Secret `MAIL_TO` thành danh sách các email phân cách nhau bởi dấu phẩy:

```text
nguoinhan1@gmail.com, nguoinhan2@gmail.com, team@domain.com
```

Không cần sửa lại file workflow YAML.

---

## 7. Cách thay đổi nội dung email

Chỉnh sửa trực tiếp phần dựng template trong file `.github/workflows/vercel-deploy-notification.yml` ở bước **Prepare deployment metadata and render HTML email**:

- **Đổi tiêu đề email**: sửa biến `baseSubject`.
- **Đổi các dòng thông tin trong bảng**: sửa mảng `rows`.
- **Đổi màu sắc / nút bấm / giao diện**: chỉnh các inline CSS trong biến `html` (nên giữ inline CSS và layout `<table>` để đảm bảo hiển thị chuẩn trên Gmail web và app di động).

---

## 8. Cách bật/tắt thông báo

- **Tắt tạm thời qua GitHub UI**: Vào tab **Actions** -> chọn **Vercel Production Deploy Notification** -> bấm nút `...` góc phải -> **Disable workflow**. Khi cần bật lại, chọn **Enable workflow**.
- **Tắt bằng code**: Xóa hoặc đổi tên file `.github/workflows/vercel-deploy-notification.yml`.

---

## 9. Cách xử lý khi workflow không trigger

1. **Kiểm tra xem deployment có phải Preview hay không**: Workflow chủ đích bỏ qua các deployment có `environment != 'production'` (Preview, Cancel, Failed, Ignored, Skipped, Pending).
2. **Kiểm tra `VERCEL_PROJECT_ID`**: Nếu đã đặt biến `VERCEL_PROJECT_ID`, đối chiếu lại với Project ID thực tế trong **Vercel Dashboard -> Project -> Settings -> General** (bắt đầu bằng `prj_...`).
3. **Kiểm tra `NOTIFY_ON_PROMOTED_ONLY`**: Nếu đang bật `true`, workflow sẽ chỉ chạy khi có sự kiện `vercel.deployment.promoted`.
4. **Kiểm tra vị trí file workflow**: Đảm bảo file `.github/workflows/vercel-deploy-notification.yml` đã được push lên **default branch** (`main`) của repository; GitHub chỉ kích hoạt `repository_dispatch` từ workflow nằm trên default branch.
5. **Kiểm tra quyền Vercel GitHub App**: Vào GitHub -> **Settings -> Integrations -> Applications -> Vercel** xác nhận repo nằm trong danh sách được cấp quyền.

---

## 10. Cách xử lý lỗi SMTP Authentication

Nếu bước gửi email báo lỗi xác thực (ví dụ `535-5.7.8 Username and Password not accepted`):

1. Kiểm tra `SMTP_USERNAME` có đúng là địa chỉ Gmail đầy đủ (`...@gmail.com`) khớp với tài khoản đã tạo App Password hay chưa.
2. Kiểm tra `SMTP_PASSWORD` phải là **Google App Password 16 ký tự**, không phải mật khẩu đăng nhập Gmail thông thường.
3. Đảm bảo tài khoản Gmail vẫn đang bật **2-Step Verification** (nếu tắt xác minh 2 bước, Google sẽ tự động vô hiệu hóa toàn bộ App Password).
4. Kiểm tra không có dấu xuống dòng hoặc ký tự thừa khi dán giá trị vào GitHub Secrets.
5. Nếu dùng Google Workspace của công ty, kiểm tra quản trị viên Workspace có cho phép **App Passwords / SMTP Access** hay không.
