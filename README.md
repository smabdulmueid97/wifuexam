this app is for bangladesh job exams, german, chinese , ielts all in one with wifu teacher vasper.

Live at https://wifuexam.nemonit.com

- `npm run dev`: run locally at http://localhost:3000
- `npm test`: database and CSV tests
- `npm run build` then `npm run deploy`: publish to Cloudflare

Built with Next.js (App Router, run by vinext on Cloudflare Workers) and Supabase. The Supabase
project is shared with an older app, so this app only uses tables and functions named `wifu_*`.
Admins are people whose row in the `profiles` table has the role `admin`.
