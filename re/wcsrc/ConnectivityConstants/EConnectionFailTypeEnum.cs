namespace ConnectivityConstants;

public enum EConnectionFailTypeEnum : byte
{
	E_FailTypeNone,
	E_BlutoothCreateFail,
	E_BlutoothInitiateFail,
	E_BluetoothInitFromSaveFail,
	E_BluetoothScanFail,
	E_BluetoothGetArrayFail,
	E_BluetoothConnectFail,
	E_BluetoothBackgroundCheckFail,
	E_UserNoResponse,
	E_DeviceNoResponse
}
