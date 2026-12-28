import { useEffect, useState } from "react";
import { fetchPhotoUrl } from "@/lib/customer-photos";
import { isPrivatePhoto } from "@/lib/photo-address";

interface CustomerPhotoProps extends Omit<React.ComponentProps<"img">, "src"> {
  photo: string;
  alt: string;
  /** Wraps the photo in a link that opens it in full. */
  isLinked?: boolean;
}

/** A photo from a review or a return. The server shows it only to its owner and the store, so it is asked for by session. */
export function CustomerPhoto({ photo, alt, isLinked = false, ...image }: CustomerPhotoProps) {
  const needsSession = isPrivatePhoto(photo);
  const [loaded, setLoaded] = useState<string | null>(null);

  useEffect(() => {
    if (!needsSession) return;
    let url: string | null = null;
    let isGone = false;
    fetchPhotoUrl(photo)
      .then((found) => {
        if (isGone) URL.revokeObjectURL(found);
        else setLoaded((url = found));
      })
      .catch((error) => console.warn("A photo could not be loaded:", error));
    return () => {
      isGone = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [photo, needsSession]);

  const address = needsSession ? loaded : photo;
  const picture = <img {...image} src={address ?? undefined} alt={alt} />;
  return isLinked && address ? <a href={address} target="_blank" rel="noopener noreferrer">{picture}</a> : picture;
}
