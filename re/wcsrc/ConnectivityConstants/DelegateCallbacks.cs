namespace ConnectivityConstants;

public static class DelegateCallbacks
{
	public delegate void LogCallBackDelegate(string message);

	public delegate void ConnectDelegate(EDeviceTypeEnum deviceType, ESuccessOrFailEnum successOrFail, DeviceInformationStruct deviceInformation, EConnectionFailTypeEnum connectionFailType);

	public delegate void DisconnectDelegate(EDeviceTypeEnum deviceType, ESuccessOrFailEnum successOrFail);

	public delegate void SteerModeInput(SteerData steerData);

	public delegate void WahooANTDelegate(string antId);

	public delegate void ConnectivityDataInput(ConnectedDevicesData connectivityData);

	public delegate void CycplusBC2Delegete(BC2Data buttonData);

	public delegate void OpenBikeDataDelegate(FOpenBikeDataStruct openBikeStruct);

	public static LogCallBackDelegate LoggerCallback;

	public static ConnectDelegate ConnectCallback;

	public static DisconnectDelegate DisconnectCallback;

	public static SteerModeInput SteerModeCallBack;

	public static WahooANTDelegate WahooANTCallback;

	public static ConnectivityDataInput ConnectivityCallBack;

	public static OpenBikeDataDelegate OpenBikeDataCallback;

	public static CycplusBC2Delegete BC2Delegete;
}
