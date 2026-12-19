export function LogoSlot({ compact = false }: { compact?: boolean }) {
  return (
    <span className={`logo-slot ${compact ? "is-compact" : ""}`}>
      <img src="./real-food-verified-logo.png" alt="Real Food Verified" width={compact ? 40 : 80} height={compact ? 40 : 80} />
    </span>
  );
}
