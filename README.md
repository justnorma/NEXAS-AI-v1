# Nexas AI — Native Android App (React Native / Expo)

App Android goc (khong dung WebView), noi truc tiep vao API cua `server.js` (`/api/auth/*`, `/api/otp/*`, `/api/bootstrap`, `/api/chat` stream SSE, `/api/upload`, `/api/version`).

## 2 ban cai song song khong de nhau
- **Beta (`com.nexas.ai.beta`)**: Ten *Nexas AI Beta*, icon mau cam co nhan `BETA`.
- **Chinh thuc (`com.nexas.ai`)**: Ten *Nexas AI*, icon xanh-tim.

## Cach build ra file .APK mien phi ngay tren trinh duyet (GitHub Actions)
1. Tao 1 kho (repository) moi tren GitHub.
2. Giai nen `nexas-native-app.zip` va tai toan bo file ben trong (giu nguyen thu muc `src/`, `assets/`, `.github/`) len repo do.
3. Vao tab **Actions** -> **Build Nexas Android APK** -> bam **Run workflow**.
4. Chon `beta` hoac `official`, dien link server mac dinh (co the doi lai ngay trong app bat cu luc nao), bam chay.
5. Cho khoang 5-10 phut xong, mo luot chay do keo xuong muc **Artifacts** de tai file `.apk`.

> Muon moi lan cap nhat APK sau cai de duoc len ban cu ma khong can go app, them 3 bien bi mat trong **Settings -> Secrets -> Actions**: `KEYSTORE_B64`, `KEYSTORE_PASS`, `KEY_ALIAS` (hoac build qua **Expo EAS** voi file `eas.json` co san).
