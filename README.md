![Kementerian Pengangguran Republik Alfin · Operasi mencari nafkah. Lamaran dikirim dengan serius. Sistem ini tidak terlalu serius.](kop-surat.svg)

# Auto E-Mail Loker · Phase 3

*Ijazah sudah ada, UPA sudah lulus. Sekarang mari meyakinkan dunia bahwa kita layak digaji.*

Pernah simpan loker di Instagram sambil bilang, “Nanti malam gue lamar”? Begitu ingat lagi, perusahaannya sudah mengucapkan selamat datang kepada karyawan baru.

**Auto E-Mail Loker** mengubah tautan Instagram, screenshot, atau teks lowongan menjadi draf email dan surat lamaran PDF. Google Sheets mencatat lamaran yang siap dikirim, yang sudah terkirim, dan yang masih menunggu formulir.

[Simulasi pelayanan](#simulasi-pelayanan) · [Pasang aplikasi](#pasang-aplikasi) · [Script Properties](#script-properties) · [Pengujian lokal](#pengujian-lokal)

## Simulasi pelayanan

**Perkara hari ini** — Kamu menemukan poster berikut di slide ketiga. Caption-nya cuma berbunyi *“Info selengkapnya cek poster ya, Kak 🙏”*.

> **PT Maju Mundur Terjadwal** sedang mencari **Legal Officer**.  
> Apply at `https://karier.example.test/career` **or** send your CV to `rekrutmen@example.test`.  
> Inquiries only — `info@example.test`

Tempel link Instagram. Kalau slide tersebut tersedia dan tulisannya terbaca, beginilah contoh hasil pemeriksaan **Arsiper**, satu-satunya pegawai kementerian yang berbentuk map.

| Hasil pemeriksaan | Keputusan Arsiper |
| --- | --- |
| `rekrutmen@example.test` | Masuk kolom **Penerima** karena ada instruksi mengirim CV. |
| `info@example.test` | Khusus pertanyaan. HRD di alamat ini bisa makan siang dengan tenang. |
| **Buka halaman karier** | Opsional. Kata *or* di poster berarti kamu boleh memilih jalur email. |
| **SAH MASUK BERKAS** | Sheet sudah mengonfirmasi penyimpanan. Status email berubah menjadi `TERKIRIM` setelah Gmail berhasil mengirimnya. |

Saat antrean aktif, kamu punya **10 detik** untuk memilih **Edit** atau **Batalkan**. Kalau dibiarkan, aplikasi menyimpan draf ke Sheet. Kamu bisa lanjut scroll. Kalau tab tertidur, pemicu Apps Script yang berjalan setiap menit bisa menyelesaikan penyimpanan sedikit lebih lambat.

> [!IMPORTANT]
> Hitung mundur 10 detik berlaku untuk **penyimpanan**. Gmail mengirim lewat menu **Kirim semua email siap** atau pemicu harian yang kamu pasang. Periksa baris berstatus kosong di kolom F sebelum mengirim. Baris itu masuk antrean aktif.

## Loket pengaduan masyarakat

<details>
<summary><strong>“Lho, kok yang kebaca cuma slide pertama?”</strong></summary>

Dengan `APIFY_TOKEN`, aplikasi meminta caption dan media posting Instagram publik melalui Apify. Aplikasi memproses hingga empat gambar. Kadang penyedia hanya mengembalikan sampul carousel. Buka **Bahan yang dipakai untuk draf** untuk memeriksa gambar yang masuk. Kalau alamat rekrutmen ada di slide yang terlewat, unggah screenshot slide itu.

Untuk LinkedIn, sertakan deskripsi atau screenshot bersama tautannya.

</details>

<details>
<summary><strong>“Sudah kirim CV, kok masih disuruh isi formulir?”</strong></summary>

Kalau perusahaan meminta email **dan** formulir, keduanya dilacak terpisah. Buka **Perlu isi formulir** untuk melihat daftar yang masih menunggu. Pilih **Buka formulir**, isi di situs tujuan, lalu klik **Tandai sudah diisi**. Kalau link hanya ada di bio, gunakan **Tambah link**.

Kalau alamat penerima belum jelas, periksa draf berstatus `PERLU_VERIFIKASI_EMAIL`. Kalau ada kode QR, cek tujuan QR di poster.

</details>

<details>
<summary><strong>“Bisa bikin surat bahasa Inggris? Pengalaman tiga tahun sekalian?”</strong></summary>

Surat bisa dibuat dalam bahasa Indonesia atau Inggris dari templat Google Docs. Gemini menerima ringkasan profil dan diminta membedakan pengalaman langsung, keterampilan yang relevan, pengetahuan dasar, dan syarat yang belum terpenuhi.

Untuk tambahan pengalaman tiga tahun, estimasi layanan kementerian saat ini masih tiga tahun.

</details>

## Pasang aplikasi

Setiap pengguna menjalankan salinan pribadi dengan akun Google miliknya. Siapkan Google Sheets, Google Drive, dan kunci Gemini. Tambahkan token Apify bila ingin membaca posting Instagram lewat Apify.

1. Buat spreadsheet privat dengan tab **Email Queue**. Salin baris berikut ke A1 dan pastikan judul kolom tersebar dari A sampai P. Gunakan tab khusus karena aplikasi membaca dan menulis berdasarkan urutan kolom.

   ```text
   Perusahaan	Penerima	Posisi	Subjek	Pesan	Status	Ijazah	Transkrip	PKPA/UPA	CV	ID Lampiran Tambahan	Kategori	CC	Link GForm	Mode GForm & Catatan AI	ID Surat Lamaran PDF
   ```

   Aplikasi menambahkan kolom ID untuk melacak draf. Tab lama bernama `RAW-lOKER EMAIL` juga didukung.

2. Buka **Extensions → Apps Script**, gunakan runtime V8, lalu salin `Code.Gs` dan `Phase3.Gs` ke file skrip bernama **Code** dan **Phase3**. Buat file HTML **Index** dari `Index.html`. File `EmailTemplate.html` disediakan untuk kompatibilitas dengan versi lama. Pengiriman saat ini membentuk isi HTML di backend.
3. Di **Project Settings → Script Properties**, masukkan properti yang diperlukan satu per satu. Nama properti tersedia di [templat kosong](script-properties.example.json). Simpan nilai asli di proyek privat. Batasi akses editor karena editor bisa membaca properti skrip.
4. Pilih **Deploy → New deployment → Web app**. Jalankan sebagai pemilik dan batasi akses ke **Only myself / Hanya saya**. Aplikasi mempunyai akses ke Gmail, Sheets dan Drive milik pemilik.
5. Uji dengan data fiktif di Sheet terpisah dan tanpa pemicu pengiriman. Pilih **Tidak Perlu** untuk PDF bila templat belum siap. Gunakan alamat berdomain `example.test` untuk simulasi. Periksa hasil dan kosongkan data uji sebelum mengaktifkan pengiriman nyata.

## Script Properties

Untuk uji pertama, isi `CANDIDATE_NAME`, `CANDIDATE_SUMMARY`, `GEMINI_KEYS`, dan `SPREADSHEET_ID`. Pilih **Tidak Perlu** pada bahasa surat dan hilangkan centang lampiran yang belum tersedia. Biarkan antrean aktif untuk menguji penyimpanan di Sheet uji.

<details>
<summary><strong>Daftar properti lengkap</strong></summary>

| Nama | Nilai yang diperlukan |
| --- | --- |
| `CANDIDATE_NAME` | Nama untuk profil, tanda tangan email, dan nama file PDF. Wajib. |
| `CANDIDATE_SUMMARY` | Ringkasan faktual pendidikan, pengalaman, keterampilan dan batas kompetensi. Wajib. Contoh fiktif — “Lulusan administrasi. Pernah mengarsipkan dokumen dan menyusun laporan bulanan saat magang.” |
| `GEMINI_KEYS` | Satu hingga tiga kunci Gemini, dipisahkan koma. Wajib untuk analisis. |
| `GEMINI_MODEL` | ID model yang mendukung gambar dan respons JSON, sesuai akses akun. |
| `SPREADSHEET_ID` | ID spreadsheet antrean. Isi agar web app dan pemicu memakai Sheet yang sama. |
| `ID_CV` | ID file Drive untuk CV utama. Wajib saat CV dipilih. |
| `CANDIDATE_EMAIL`, `CANDIDATE_PHONE`, `CANDIDATE_LINKEDIN` | Kontak opsional untuk tanda tangan. |
| `ID_TEMPLATE_DOCS`, `COVER_LETTER_FOLDER_ID` | ID templat Google Docs dan folder privat untuk surat PDF. Siapkan keduanya bila memakai pilihan PDF bawaan. |
| `FOLDER_TAMBAHAN_ID` | Folder Drive privat untuk unggahan tambahan dan pintasan Drive. |
| `ID_IJAZAH`, `ID_TRANSKRIP`, `ID_PKPA_UPA` | ID dokumen saat lampiran terkait dipilih. |
| `CV_HISTORY_FOLDER_ID` | Folder khusus untuk menghitung versi CV di dasbor. |
| `APIFY_TOKEN` | Token opsional untuk actor `apify/instagram-post-scraper`. Biaya mengikuti penggunaan dan tarif akun. |
| `INSTAGRAM_ACCESS_TOKEN`, `INSTAGRAM_ACCOUNT_ID`, `INSTAGRAM_API_VERSION` | Opsional untuk membaca media akun Instagram terhubung saat Apify tidak dikonfigurasi. |
| `COVER_LETTER_RETENTION_MODE` | Kosongkan untuk menonaktifkan pembersihan. Nilai `TRASH` mengizinkan pemindahan surat lama ke sampah. |

</details>

## Surat dan jadwal

<details>
<summary><strong>Penanda templat surat di Google Docs</strong></summary>

Di templat Google Docs, atur kop dan tanda tangan sendiri. Gunakan penanda berikut sesuai tata letak surat. Tulis setiap penanda dalam satu gaya teks.

```text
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
```

</details>

- **Pengiriman** — Untuk jadwal 10–11 WIB, pilih zona waktu Asia/Jakarta lalu buat pemicu harian untuk `kirimEmailOtomatis` pada rentang tersebut. Periksa semua baris siap kirim sebelum memasang pemicu.
- **Retensi** — Gunakan folder khusus surat. Jalankan `previewRetensiSuratLamaran_` dan periksa log. Jika hasilnya sesuai, atur mode `TRASH` dan jalankan `pasangTriggerRetensiSuratLamaran_`. Pemicu memeriksa surat yang berumur lebih dari tiga bulan serta melindungi file yang masih dirujuk antrean aktif.

## Ke mana data saya pergi?

Gemini menerima nama, ringkasan kandidat, teks dan gambar lowongan. Kontak tanda tangan ditambahkan setelah analisis. Hindari memasukkan data rahasia ke ringkasan. Apify menerima URL Instagram saat integrasi aktif. Ketersediaan caption dan gambar bergantung pada akses posting. Biaya Apify mengikuti tarif actor dan penggunaan akun.

Draf otomatis memakai cache, file sementara di Drive dan pemicu Apps Script. Sheet menyimpan isi lamaran dan referensi lampiran. Gunakan folder privat dan tinjau hasil OCR sebelum mengaktifkan pemicu pengiriman.

## Pengujian lokal

Dengan Node.js 20 atau lebih baru, jalankan perintah berikut dari direktori proyek.

```sh
node tests/phase-2c.test.cjs
```

Rangkaian tes mencakup Phase 2C dan Phase 3. Layanan Google, Gemini, dan Apify disimulasikan sehingga pengujian lokal tidak memerlukan kredensial atau mengirim email.

---

**Alfin Fadhli, S.H.**  
Pengembang merangkap pemohon layanan · Kementerian Pengangguran, Republik Alfin

*Bila suatu hari repo ini sepi pembaruan, semoga karena menterinya sudah bekerja.*
