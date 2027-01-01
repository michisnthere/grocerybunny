import Icon from "./Icon.jsx";

export default function SavedStorageNotice() {
  return (
    <aside className="saved-storage-notice" aria-label="Saved collection storage notice">
      <span className="saved-storage-notice__icon" aria-hidden="true">
        <Icon name="bookmark" size={17} />
      </span>
      <div>
        <strong>Temporary browser storage.</strong>
        <span>
          Saved collections stay in this browser on this device only. They are not synced to an
          account or other devices. Account storage is not connected yet.
        </span>
      </div>
    </aside>
  );
}
