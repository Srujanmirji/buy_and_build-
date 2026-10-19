import { Link } from 'react-router';

export function HomeBrand() {
  return (
    <Link className="home-brand" to="/" aria-label="Buy N Build">
      <span>
        <img src="/logo-mark.png" alt="" width={624} height={312} />
      </span>
      Buy N Build
    </Link>
  );
}
