using System.Runtime.InteropServices;

namespace ConnectivityConstants;

[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
public struct DeviceInformationStruct
{
	public EHardwareProtocolType hardwareProtocolType;

	public EDeviceTypeEnum deviceType;

	public string deviceName;

	public string deviceUuid;

	public string manufactureName;

	public string modelNumber;

	public string serialNumber;

	public string displayValue;

	[MarshalAs(UnmanagedType.I1)]
	public bool isConnected;

	[MarshalAs(UnmanagedType.I1)]
	public bool hasPower;

	[MarshalAs(UnmanagedType.I1)]
	public bool hasCadence;

	[MarshalAs(UnmanagedType.I1)]
	public bool hasHeart;

	[MarshalAs(UnmanagedType.I1)]
	public bool hasSpeed;

	[MarshalAs(UnmanagedType.I1)]
	public bool hasControllable;
}
