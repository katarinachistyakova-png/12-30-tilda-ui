UA="Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/126 Safari/537.36"
paths=(
"/"
"/catalogy"
"/collection?gender=women&style=casual&category=%D0%9E%D0%B1%D1%83%D0%B2%D1%8C&category=%D0%90%D0%BA%D1%81%D0%B5%D1%81%D1%81%D1%83%D0%B0%D1%80%D1%8B&sort=price-asc"
"/garage-sale?gender=men"
"/catalogy/tproduct/797040197-682325177403-velotufli-adidas-five-ten-hellcat-pro"
"/future_mainpage/tproduct/796529895-152963402533-bomber-iz-shersti-uteplennii12storeez"
"/catalogy?tfc_sort[797040197]=created:desc&tfc_query[797040197]=%D0%BA%D1%83%D1%80%D1%82%D0%BA%D0%B0&tfc_div=:::"
"/?utm_source=ig&utm_medium=social&utm_content=link_in_bio"
"/applicationform"
"/aboutus"
"/forbuyers"
"/feed-fb.csv"
"/sitemap-store.xml"
"/robots.txt"
)
ok=0; bad=0
for host in 12-30.ru www.12-30.ru; do for p in "${paths[@]}"; do
  src="http://$host$p"
  first=$(curl -g -s -o /dev/null -A "$UA" -D - "$src" | tr -d '\r'); code=$(echo "$first" | head -1 | awk '{print $2}'); loc=$(echo "$first" | grep -i '^location:' | sed 's/^[Ll]ocation: //')
  want="https://$host$p"
  final=$(curl -g -s -o /dev/null -L --max-redirs 4 -A "$UA" -w '%{http_code} %{num_redirects} %{url_effective}' "$src")
  fcode=$(echo "$final" | awk '{print $1}'); nred=$(echo "$final" | awk '{print $2}')
  hs=$(curl -g -s -o /dev/null -A "$UA" -w '%{http_code} %{num_redirects}' "https://$host$p")
  status=OK; [ "$code" = 301 ] || status=BAD; [ "$loc" = "$want" ] || status=BAD; [ "$fcode" = 200 ] || status=BAD; [ "$nred" = 1 ] || status=BAD; [ "$hs" = "200 0" ] || status=BAD
  [ $status = OK ] && ok=$((ok+1)) || bad=$((bad+1))
  printf "%-3s %-14s http→%s %s | после редиректа %s (%s шаг) | https напрямую %s\n" "$status" "$host" "$code" "$([ "$loc" = "$want" ] && echo 'Location=тот же путь+query' || echo "Location=$loc")" "$fcode" "$nred" "$hs" | cut -c1-175 ; [ $status = BAD ] && echo "      path: $p"
done; done; echo "ИТОГО: OK $ok, проблем $bad"
