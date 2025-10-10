

export function LocationPromptPopup({ 
    onEnableLocation, 
    onDismiss, 
    isRequestingLocation 
}: { 
    onEnableLocation: () => void; 
    onDismiss: () => void; 
    isRequestingLocation: boolean;
}) {
    return (
        
        <div className="locationPopupOverlay">
            <div className="locationPopup">
                <div className="locationPopupContent">
                    <div className="locationPopupIcon">📍</div>
                    <h3 className="locationPopupTitle">Enable Location for Better Results</h3>
                    <p className="locationPopupDescription">
                        Shtabi works best when it knows your location. This helps us find places near you and provide accurate recommendations.
                    </p>
                    <div className="locationPopupButtons">
                        <button 
                            className="locationPopupButton primary" 
                            onClick={onEnableLocation}
                            disabled={isRequestingLocation}
                        >
                            {isRequestingLocation ? 'Getting Location...' : 'Enable Location'}
                        </button>
                        <button 
                            className="locationPopupButton secondary" 
                            onClick={onDismiss}
                            disabled={isRequestingLocation}
                        >
                            Not now
                        </button>
                    </div>
                    <p className="locationPopupNote">
                        You can enable location anytime from the header
                    </p>
                </div>
            </div>
        </div>
    );
}


