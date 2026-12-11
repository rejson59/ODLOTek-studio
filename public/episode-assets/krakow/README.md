# Wklejki odcinka „Kraków • Monte Cassino”

`asset-slots.json` to katalog dziewięciu slotów graficznych (rekwizyty oraz Sukiennice, Kościół Mariacki i opactwo). Podmieniaj pliki SVG pod tymi samymi nazwami — nie trzeba zmieniać kodu ani proporcji scen. Renderer przełącza się na nową wklejkę po jej załadowaniu; do tego momentu korzysta z wektorowego zastępnika narysowanego w kodzie.

Elementy wymagające płynnego ruchu nie są obrazkami: bębny i wajcha automatu, monety, odrzutowiec, gołębie, ekipy w vanach, budowlańcy i budowa klasztoru są animowani wektorowo w `src/lib/krakowEpisodeRenderer.ts`.
