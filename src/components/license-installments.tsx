import styles from "./license-installments.module.css";

const pesos = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function LicenseInstallments({ price }: { price: number }) {
  return (
    <div className={styles.offer}>
      <strong className={styles.headline}>
        <span className={styles.number}>3</span>{" "}
        <span>cuotas sin interés
          <span className={styles.amount}>de ${pesos.format(price / 3)}</span>
        </span>
      </strong>
      <small className={styles.terms}>
        Con tarjetas de crédito habilitadas en Mercado Pago. Excepto American Express.
      </small>
    </div>
  );
}
