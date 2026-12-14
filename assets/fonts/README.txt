SHINZO — polices optionnelles

Le projet source fait référence à quatre fichiers Geist-*.ttf qui n’ont pas été
retrouvés dans Emergent. Aucun fichier de police n’a été inventé ou inséré.

La copie « prête pour prebuild » utilise TEMPORAIREMENT des polices système.
Le code concerné se trouve dans src/ui/tokens.ts et app/_layout.tsx.

Si vous obtenez ultérieurement des fichiers Geist authentiques, conformes à
leurs licences, placez-les ici :
  Geist-Regular.ttf
  Geist-Medium.ttf
  Geist-SemiBold.ttf
  Geist-Bold.ttf
Puis restaurez la logique useFonts de l’original (archive 90 fichiers)
et les noms des familles dans src/ui/tokens.ts.

NE CRÉEZ PAS de fichiers .ttf vides : Metro échouerait à les charger.
