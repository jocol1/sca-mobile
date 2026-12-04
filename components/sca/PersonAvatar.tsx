import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Image, Text, View } from "react-native";
import { initialsOf } from "@/lib/sca/core/person";
import { readPortrait } from "@/lib/sca/core/portrait";
import { scaRequest } from "@/lib/sca/http";
import { font } from "@/lib/sca/theme";
import type { ScaDossier } from "@/lib/sca/types";

type PersonAvatarProps = {
  dossier: ScaDossier;
  name: string;
  size: number;
  textSize: number;
  tone: { bg: string; fg: string };
};

/** Photo from Tìm trên mạng / library when set; initials otherwise. */
export function PersonAvatar({ dossier, name, size, textSize, tone }: PersonAvatarProps) {
  const photo = readPortrait(dossier.fields.find((field) => field.key === "portrait")?.value ?? "").photo;
  // Remember which photo failed, so a new person or a new photo is tried again.
  const photoKey = `${dossier.id}|${photo}`;
  const [brokenKey, setBrokenKey] = useState("");
  const broken = brokenKey === photoKey;
  // The web <img> follows a 302; sca-api answers `{ url }` with a signed address instead.
  const signed = useQuery({
    queryKey: ["sca", "photo", dossier.id, photo],
    enabled: Boolean(photo),
    staleTime: 30 * 60_000,
    queryFn: async () => {
      const response = await scaRequest(`/api/sca/photo?id=${encodeURIComponent(dossier.id)}`);
      const body = (await response.json().catch(() => null)) as { url?: string } | null;
      return response.ok && body?.url ? body.url : null;
    },
  });
  const shape = { height: size, width: size, borderRadius: size / 2 };
  if (photo && !broken && signed.data) {
    return <Image source={{ uri: signed.data }} style={shape} resizeMode="cover" onError={() => setBrokenKey(photoKey)} accessibilityIgnoresInvertColors />;
  }
  return (
    <View style={[shape, { alignItems: "center", justifyContent: "center", backgroundColor: tone.bg }]}>
      <Text style={{ fontFamily: font.semibold, fontSize: textSize, color: tone.fg }}>{initialsOf(name)}</Text>
    </View>
  );
}
