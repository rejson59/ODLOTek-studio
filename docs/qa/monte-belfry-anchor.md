# Hejnalista na galeryjce — poprawka po image-12

Baza a0812de (PR84). Początkowe x aktora .84w różniło się od środka wieży .90w, a jego klucze y/rotation były niezależne od transformacji walącej się galeryjki.

Dodano `krakowBelfryPose`, używane przez wieżę oraz faktycznie rysowaną postać. Stopy stoją na środku górnej powierzchni galeryjki; po .26 obie warstwy korzystają z tego samego obrotu i opadania. W pionie całą parę przesunięto na .78w, aby początek ujęcia nie ucinał postaci. Zapisane klucze i dane odcinka pozostają nienaruszone; korekta jest renderowana tylko w krakow-15-budowa dla hejnalisty.

Obejrzano plansze 5%/55%/95% w obu formatach oraz końcową próbkę pionową 5%. Test geometryczny sprawdza kontakt stóp z powierzchnią w 8 momentach i 3 rozdzielczościach.137 testów, typecheck i build PASS (lokalna walidacja przed ostatnim przesunięciem .90→.78 w pionie; test geometrii po tej zmianie również PASS).366 klatek opublikowanych Spider/Sushi identycznych z bazą. Bez zmian tekstu/audio/ID/kolejności/czasów. Nie jest to odsłuch ani nieprzerwany seans.
