import type { Catalog } from '../catalog-types';

type Props = {
  catalog: Catalog;
}

export function Footer({ catalog }: Props) {
  return (
      <footer className="foot">
        <div className="foot-inner">
          <p>
            Open Publisher
          </p>
          <p>
            <a href="https://github.com/crafter-station/openpublisher">
              GitHub
            </a>
            {" "}<span className="dot"></span>{" "}
            {"Catalog built "}{catalog.generatedAt}
          </p>
        </div>
      </footer>
  );
}
