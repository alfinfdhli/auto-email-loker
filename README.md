Auto E-Mail Loker · Phase 3
Aplikasi Google Apps Script untuk mengubah informasi lowongan menjadi draf email, membuat surat lamaran PDF, dan mengelola antrean lamaran di Google Sheets. Setiap pengguna menjalankan salinan pribadi dengan akun Google miliknya.
Cara kerja
1. Tempel teks, unggah screenshot, atau tempel URL posting Instagram publik. Untuk LinkedIn, sertakan teks atau screenshot.
2. Gemini membaca sumber dan menyusun draf berdasarkan profil yang dikonfigurasi. Periksa perusahaan, posisi, penerima, CC, dan berkas.
3. Saat antrean aktif, draf dijadwalkan masuk Sheet setelah 10 detik. Edit menghentikan hitungan dan memakai kembali hasil analisis. Batalkan membatalkan draf yang masih menunggu. Jika tab tertidur, pemicu per menit dapat menyelesaikan penyimpanan lebih lambat.
4. Lamaran dengan penerima yang meragukan masuk peninjauan. Aplikasi dapat mencatat email dan tautan karier secara bersamaan. Pengguna membuka dan mengisi formulir sendiri.
5. Pengiriman lewat Gmail berjalan melalui menu kirim atau pemicu terjadwal yang dipasang pemilik. Baris dengan status kosong masuk antrean pengiriman.
Instalasi pribadi
1. Buat spreadsheet privat dengan tab Email Queue. Salin satu baris di bawah ini ke A1. Gunakan tab khusus karena aplikasi membaca dan menulis berdasarkan urutan kolom.
   Perusahaan	Penerima	Posisi	Subjek	Pesan	Status	Ijazah	Transkrip	PKPA/UPA	CV	ID Lampiran Tambahan	Kategori	CC	Link GForm	Mode GForm & Catatan AI	ID Surat Lamaran PDF
   Aplikasi menambahkan kolom ID untuk melacak draf. Tab lama bernama RAW-lOKER EMAIL juga didukung.
2. Buka Extensions → Apps Script, gunakan runtime V8, lalu salin Code.Gs dan Phase3.Gs ke file skrip bernama Code dan Phase3. Buat file HTML Index dari Index.html. File EmailTemplate.html disediakan untuk kompatibilitas dengan versi lama. Pengiriman saat ini membentuk isi HTML di backend.
3. Di Project Settings → Script Properties, masukkan properti yang diperlukan satu per satu. Nama properti tersedia di templat kosong. Simpan nilai asli di proyek privat. Batasi akses editor karena editor bisa membaca properti skrip.
4. Pilih Deploy → New deployment → Web app. Jalankan sebagai pemilik dan batasi akses ke Only myself / Hanya saya. Aplikasi mempunyai akses ke Gmail, Sheets dan Drive milik pemilik.
5. Uji dengan data fiktif di Sheet terpisah dan tanpa pemicu pengiriman. Pilih Tidak Perlu untuk PDF bila templat belum siap. Gunakan alamat berdomain example.test untuk simulasi. Periksa hasil dan kosongkan data uji sebelum mengaktifkan pengiriman nyata.
Script Properties
Nama	Nilai yang diperlukan
CANDIDATE_NAME	Nama untuk profil, tanda tangan email, dan nama file PDF. Wajib.
CANDIDATE_SUMMARY	Ringkasan faktual pendidikan, pengalaman, keterampilan dan batas kompetensi. Wajib. Contoh fiktif — “Lulusan administrasi. Pernah mengarsipkan dokumen dan menyusun laporan bulanan saat magang.”
GEMINI_KEYS	Satu hingga tiga kunci Gemini, dipisahkan koma. Wajib untuk analisis.
GEMINI_MODEL	ID model yang mendukung gambar dan respons JSON, sesuai akses akun.
SPREADSHEET_ID	ID spreadsheet antrean. Isi agar web app dan pemicu memakai Sheet yang sama.
ID_CV	ID file Drive untuk CV utama. Wajib saat CV dipilih.
CANDIDATE_EMAIL, CANDIDATE_PHONE, CANDIDATE_LINKEDIN	Kontak opsional untuk tanda tangan.
ID_TEMPLATE_DOCS, COVER_LETTER_FOLDER_ID	ID templat Google Docs dan folder privat untuk surat PDF. Siapkan keduanya bila memakai pilihan PDF bawaan.
FOLDER_TAMBAHAN_ID	Folder Drive privat untuk unggahan tambahan dan pintasan Drive.
ID_IJAZAH, ID_TRANSKRIP, ID_PKPA_UPA	ID dokumen saat lampiran terkait dipilih.
CV_HISTORY_FOLDER_ID	Folder khusus untuk menghitung versi CV di dasbor.
APIFY_TOKEN	Token opsional untuk actor apify/instagram-post-scraper. Biaya mengikuti penggunaan dan tarif akun.
INSTAGRAM_ACCESS_TOKEN, INSTAGRAM_ACCOUNT_ID, INSTAGRAM_API_VERSION	Opsional untuk membaca media akun Instagram terhubung saat Apify tidak dikonfigurasi.
COVER_LETTER_RETENTION_MODE	Kosongkan untuk menonaktifkan pembersihan. Nilai TRASH mengizinkan pemindahan surat lama ke sampah.


Surat dan jadwal
Di templat Google Docs, atur kop dan tanda tangan sendiri. Gunakan penanda berikut sesuai tata letak surat. Tulis setiap penanda dalam satu gaya teks.
{{STATUS_PENEMPATAN}}
{{TANGGAL}}
{{PENERIMA}}
{{NAMA_PERUSAHAAN}}
{{ALAMAT_PERUSAHAAN}}
{{LABEL_PERIHAL}}
{{SALAM_PEMBUKA}}
{{PARAGRAF_1}}
{{PARAGRAF_2}}
{{PARAGRAF_3}}
{{PARAGRAF_4}}
{{PARAGRAF_5}}
{{SALAM_PENUTUP}}
- Pengiriman — Untuk jadwal 10–11 WIB, pilih zona waktu Asia/Jakarta lalu buat pemicu harian untuk kirimEmailOtomatis pada rentang tersebut. Periksa semua baris siap kirim sebelum memasang pemicu.
- Retensi — Gunakan folder khusus surat. Jalankan previewRetensiSuratLamaran_ dan periksa log. Jika hasilnya sesuai, atur mode TRASH dan jalankan pasangTriggerRetensiSuratLamaran_. Pemicu memeriksa surat yang berumur lebih dari tiga bulan serta melindungi file yang masih dirujuk antrean aktif.
Privasi dan batasan
Gemini menerima nama, ringkasan kandidat, teks dan gambar lowongan. Kontak tanda tangan ditambahkan setelah analisis. Hindari memasukkan data rahasia ke ringkasan. Apify menerima URL Instagram saat integrasi aktif. Ketersediaan caption dan gambar bergantung pada akses posting. Aplikasi memproses hingga empat gambar dan sebagian carousel hanya menyediakan sampul.

Draf otomatis memakai cache, file sementara di Drive dan pemicu Apps Script. Sheet menyimpan isi lamaran dan referensi lampiran. Gunakan folder privat dan tinjau hasil OCR sebelum mengaktifkan pemicu pengiriman.
Pengujian lokal
Dengan Node.js 20 atau lebih baru, jalankan perintah berikut dari direktori proyek.
node tests/phase-2c.test.cjs
Rangkaian tes mencakup Phase 2C dan Phase 3. Layanan Google, Gemini, dan Apify disimulasikan sehingga pengujian lokal tidak memerlukan kredensial atau mengirim email.
