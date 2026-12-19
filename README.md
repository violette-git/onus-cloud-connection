Built ONUS site for deploys from your PC (not source).
- dist/: production build of onus-v2 2927b21 (song conversations + stream song fix). Deploy: npx wrangler@4 pages deploy dist --project-name onus --branch main
- dist-mock/: demo preview with clearly labeled fake data (no real data). Deploy: npx wrangler@4 pages deploy dist-mock --project-name onus --branch demo-convo
