import Link from "next/link";
import Image from "next/image";
export function Brand() {
  return (
    <Link className="brand" href="/">
      <Image src="/icon.svg" alt="" width={38} height={38} />
      Aashray
    </Link>
  );
}
